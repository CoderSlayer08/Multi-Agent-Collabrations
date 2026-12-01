import express from 'express';
import { z } from 'zod';
import { getSupabaseClient } from '../config/supabaseClient.js';
import { env } from '../config/env.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validate.js';
import { publishArtifactTool } from '../tools/publishTool.js';
import {
  assessGoalClarity,
  emitSseEvent,
  executeAgentWorkflow,
  recordTrace,
  subscribeSse,
} from '../services/runExecutor.js';

const router = express.Router();

const createRunSchema = z.object({
  goal: z.string().trim().min(1, 'Goal is required').max(4000, 'Goal is too long'),
  max_turns: z.coerce.number().int().min(3).max(6).optional().default(6),
});

const approveRunSchema = z.object({
  title: z.string().trim().min(3).max(200).optional(),
  content_markdown: z.string().trim().min(20).optional(),
});

const rejectRunSchema = z.object({
  reason: z.string().trim().max(1000).optional(),
});

function deriveDefaultTitle(goal, markdown) {
  const headingMatch = String(markdown || '').match(/^#\s+(.+)$/m);
  if (headingMatch?.[1]) {
    return headingMatch[1].trim().slice(0, 180);
  }
  return String(goal || 'Published AgentForge Report').trim().slice(0, 140);
}

// All run & artifact endpoints require JWT auth
router.use(authMiddleware);

/**
 * POST /api/runs
 * Starts a new @google/adk SequentialAgent + LoopAgent workflow run.
 */
router.post('/runs', validateBody(createRunSchema), async (req, res, next) => {
  try {
    const { goal, max_turns } = req.validatedBody;

    // Ambiguity / short input guard before starting ADK Runner
    const clarityIssue = assessGoalClarity(goal);
    if (clarityIssue) {
      return res.status(422).json({
        error: 'UNCERTAIN_INPUT',
        message: clarityIssue.reason,
        clarifying_questions: clarityIssue.questions,
      });
    }

    if (!env.isGeminiConfigured) {
      return res.status(503).json({
        error: 'GEMINI_NOT_CONFIGURED',
        message: 'GEMINI_API_KEY is not configured on the server. Add it to server/.env and restart.',
      });
    }

    const supabase = getSupabaseClient();
    const { data: run, error } = await supabase
      .from('agent_runs')
      .insert({
        user_id: req.user.id,
        goal,
        status: 'RUNNING',
        max_turns,
        current_turn: 0,
      })
      .select('*')
      .single();

    if (error) throw error;

    // Launch ADK workflow asynchronously so client can attach SSE immediately
    setImmediate(() => {
      executeAgentWorkflow({
        runId: run.id,
        userId: req.user.id,
        goal,
        maxTurns: max_turns,
      });
    });

    return res.status(201).json({ run });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/runs
 * Lists all runs belonging to the authenticated user.
 */
router.get('/runs', async (req, res, next) => {
  try {
    const supabase = getSupabaseClient();
    const { data: runs, error } = await supabase
      .from('agent_runs')
      .select('*')
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) throw error;
    return res.json({ runs: runs || [] });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/runs/:id
 * Fetches a single run plus its full trace timeline and published artifact (if any).
 */
router.get('/runs/:id', async (req, res, next) => {
  try {
    const supabase = getSupabaseClient();
    const runId = req.params.id;

    const { data: run, error: runErr } = await supabase
      .from('agent_runs')
      .select('*')
      .eq('id', runId)
      .eq('user_id', req.user.id)
      .maybeSingle();

    if (runErr) throw runErr;
    if (!run) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Run not found.' });
    }

    const [{ data: traces, error: traceErr }, { data: artifact, error: artErr }] =
      await Promise.all([
        supabase
          .from('agent_traces')
          .select('*')
          .eq('run_id', runId)
          .order('step_order', { ascending: true }),
        supabase
          .from('published_artifacts')
          .select('*')
          .eq('run_id', runId)
          .maybeSingle(),
      ]);

    if (traceErr) throw traceErr;
    if (artErr) throw artErr;

    return res.json({
      run,
      traces: traces || [],
      artifact: artifact || null,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/runs/:id/stream
 * Server-Sent Events (SSE) stream for live ADK Runner trace events + HITL approval notification.
 */
router.get('/runs/:id/stream', async (req, res, next) => {
  try {
    const supabase = getSupabaseClient();
    const runId = req.params.id;

    const { data: run, error: runErr } = await supabase
      .from('agent_runs')
      .select('*')
      .eq('id', runId)
      .eq('user_id', req.user.id)
      .maybeSingle();

    if (runErr) throw runErr;
    if (!run) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Run not found.' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const writeEvent = (name, payload) => {
      res.write(`event: ${name}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    // Send current run snapshot and catch up on any persisted traces
    writeEvent('run_state', {
      id: run.id,
      status: run.status,
      current_turn: run.current_turn,
      max_turns: run.max_turns,
      plan_json: run.plan_json,
    });

    const { data: existingTraces } = await supabase
      .from('agent_traces')
      .select('*')
      .eq('run_id', runId)
      .order('step_order', { ascending: true });

    for (const trace of existingTraces || []) {
      writeEvent('trace', trace);
    }

    if (run.status === 'AWAITING_APPROVAL') {
      writeEvent('approval_required', { run });
    } else if (run.status === 'COMPLETED') {
      writeEvent('run_completed', { run });
    } else if (run.status === 'FAILED') {
      writeEvent('run_failed', { run, error: 'Run failed.' });
    } else if (run.status === 'REJECTED') {
      writeEvent('run_rejected', { run });
    }

    const unsubscribe = subscribeSse(runId, res);
    const keepAliveTimer = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepAliveTimer);
      }
    }, 15000);

    req.on('close', () => {
      clearInterval(keepAliveTimer);
      unsubscribe();
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/runs/:id/approve
 * Human-in-the-Loop approval endpoint: executes publish_artifact_tool and marks run COMPLETED.
 */
router.post('/runs/:id/approve', validateBody(approveRunSchema), async (req, res, next) => {
  try {
    const supabase = getSupabaseClient();
    const runId = req.params.id;

    const { data: run, error: runErr } = await supabase
      .from('agent_runs')
      .select('*')
      .eq('id', runId)
      .eq('user_id', req.user.id)
      .maybeSingle();

    if (runErr) throw runErr;
    if (!run) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Run not found.' });
    }

    if (run.status !== 'AWAITING_APPROVAL') {
      return res.status(409).json({
        error: 'INVALID_STATE',
        message: `Run cannot be approved while status is "${run.status}".`,
      });
    }

    const contentMarkdown = req.validatedBody.content_markdown || run.final_output;
    if (!contentMarkdown || contentMarkdown.trim().length < 20) {
      return res.status(400).json({
        error: 'EMPTY_DRAFT',
        message: 'No draft content is available to publish.',
      });
    }

    const title = req.validatedBody.title || deriveDefaultTitle(run.goal, contentMarkdown);

    // Get next step_order for traces
    const { data: lastTrace } = await supabase
      .from('agent_traces')
      .select('step_order')
      .eq('run_id', runId)
      .order('step_order', { ascending: false })
      .limit(1)
      .maybeSingle();

    let nextStepOrder = (lastTrace?.step_order || 0) + 1;

    await recordTrace({
      runId,
      stepOrder: nextStepOrder++,
      agentName: 'orchestrator',
      eventType: 'TOOL_CALL',
      payload: {
        tool_name: 'publish_artifact_tool',
        args: { runId, userId: req.user.id, title, content_length: contentMarkdown.length },
        approved_by: req.user.email,
      },
    });

    // Execute the HITL-gated ADK FunctionTool
    const publishResult = await publishArtifactTool.execute({
      runId,
      userId: req.user.id,
      title,
      contentMarkdown,
    });

    await recordTrace({
      runId,
      stepOrder: nextStepOrder++,
      agentName: 'orchestrator',
      eventType: 'TOOL_RESULT',
      payload: {
        tool_name: 'publish_artifact_tool',
        response: {
          published: true,
          artifact_id: publishResult.artifact.id,
          title: publishResult.artifact.title,
          published_at: publishResult.artifact.published_at,
        },
      },
    });

    const { data: completedRun, error: updateErr } = await supabase
      .from('agent_runs')
      .update({
        status: 'COMPLETED',
        final_output: contentMarkdown,
      })
      .eq('id', runId)
      .select('*')
      .single();

    if (updateErr) throw updateErr;

    emitSseEvent(runId, 'run_completed', {
      run: completedRun,
      artifact: publishResult.artifact,
    });

    return res.json({
      run: completedRun,
      artifact: publishResult.artifact,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/runs/:id/reject
 * Rejects the draft at the HITL gate and marks run REJECTED without publishing.
 */
router.post('/runs/:id/reject', validateBody(rejectRunSchema), async (req, res, next) => {
  try {
    const supabase = getSupabaseClient();
    const runId = req.params.id;

    const { data: run, error: runErr } = await supabase
      .from('agent_runs')
      .select('*')
      .eq('id', runId)
      .eq('user_id', req.user.id)
      .maybeSingle();

    if (runErr) throw runErr;
    if (!run) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Run not found.' });
    }

    if (run.status !== 'AWAITING_APPROVAL') {
      return res.status(409).json({
        error: 'INVALID_STATE',
        message: `Run cannot be rejected while status is "${run.status}".`,
      });
    }

    const { data: lastTrace } = await supabase
      .from('agent_traces')
      .select('step_order')
      .eq('run_id', runId)
      .order('step_order', { ascending: false })
      .limit(1)
      .maybeSingle();

    await recordTrace({
      runId,
      stepOrder: (lastTrace?.step_order || 0) + 1,
      agentName: 'orchestrator',
      eventType: 'APPROVAL_GATE',
      payload: {
        decision: 'REJECTED',
        reason: req.validatedBody.reason || 'Rejected by human reviewer prior to publishing.',
        rejected_by: req.user.email,
      },
    });

    const { data: rejectedRun, error: updateErr } = await supabase
      .from('agent_runs')
      .update({ status: 'REJECTED' })
      .eq('id', runId)
      .select('*')
      .single();

    if (updateErr) throw updateErr;

    emitSseEvent(runId, 'run_rejected', { run: rejectedRun });
    return res.json({ run: rejectedRun });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/artifacts
 * Lists all published artifacts for the authenticated user.
 */
router.get('/artifacts', async (req, res, next) => {
  try {
    const supabase = getSupabaseClient();
    const { data: artifacts, error } = await supabase
      .from('published_artifacts')
      .select('*')
      .eq('user_id', req.user.id)
      .order('published_at', { ascending: false })
      .limit(50);

    if (error) throw error;
    return res.json({ artifacts: artifacts || [] });
  } catch (err) {
    return next(err);
  }
});

export default router;

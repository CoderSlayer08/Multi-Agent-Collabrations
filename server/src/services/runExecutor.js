import { getFunctionCalls, getFunctionResponses, stringifyContent } from '@google/adk';
import { getSupabaseClient } from '../config/supabaseClient.js';
import { env } from '../config/env.js';
import { APP_NAME, createWorkflowRunner } from '../agents/rootWorkflow.js';
import { withRetry } from '../utils/retry.js';

// In-memory SSE subscriber registry keyed by runId
const runSubscribers = new Map();

export function subscribeSse(runId, res) {
  if (!runSubscribers.has(runId)) {
    runSubscribers.set(runId, new Set());
  }
  runSubscribers.get(runId).add(res);

  return () => {
    const set = runSubscribers.get(runId);
    if (!set) return;
    set.delete(res);
    if (set.size === 0) {
      runSubscribers.delete(runId);
    }
  };
}

export function emitSseEvent(runId, eventName, data) {
  const set = runSubscribers.get(runId);
  if (!set || set.size === 0) return;

  const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of set) {
    try {
      res.write(payload);
    } catch {
      // Ignore closed stream writes; cleanup happens on req.on('close')
    }
  }
}

/**
 * Validates whether a user goal is specific enough to start an agent workflow.
 * Returns null if valid, or an array of clarifying questions if ambiguous.
 */
export function assessGoalClarity(rawGoal) {
  const goal = String(rawGoal || '').trim();
  if (goal.length < 10) {
    return {
      reason: 'Goal is too short (under 10 characters) to plan a multi-agent workflow.',
      questions: [
        'What specific topic, product, or decision should the agents research?',
        'Who is the target audience or what format should the final deliverable take?',
        'Are there specific constraints, budgets, or competitors to compare?',
      ],
    };
  }

  const words = goal.split(/\s+/).filter((w) => w.length > 1);
  const vaguePhrases = [
    'help me',
    'do research',
    'write something',
    'make a report',
    'analyze this',
    'compare things',
    'test prompt',
    'hello world',
  ];
  const lower = goal.toLowerCase();
  const isVagueMatch = vaguePhrases.some((phrase) => lower === phrase || lower === `${phrase}.`);

  if (words.length < 3 || isVagueMatch) {
    return {
      reason: 'Goal is too ambiguous to determine research tools and success criteria.',
      questions: [
        'Which technologies, companies, or markets should the Researcher investigate?',
        'What quantitative metrics (e.g., pricing, ROI, TCO, timeline) should be calculated?',
        'What concrete deliverable do you want (e.g., executive brief, architecture comparison, launch plan)?',
      ],
    };
  }

  return null;
}

function normalizeAgentName(author) {
  const name = String(author || 'orchestrator').toLowerCase();
  if (['planner', 'researcher', 'writer', 'reviewer', 'orchestrator'].includes(name)) {
    return name;
  }
  return 'orchestrator';
}

function tryParseJson(text) {
  if (!text || typeof text !== 'string') return null;
  const trimmed = text.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function recordTrace({ runId, stepOrder, agentName, eventType, payload }) {
  const supabase = getSupabaseClient();
  const { data: trace, error } = await supabase
    .from('agent_traces')
    .insert({
      run_id: runId,
      step_order: stepOrder,
      agent_name: agentName,
      event_type: eventType,
      payload,
    })
    .select('*')
    .single();

  if (error) {
    console.error('[Trace Persist Error]', error);
    return null;
  }

  emitSseEvent(runId, 'trace', trace);
  return trace;
}

export async function executeAgentWorkflow({ runId, userId, goal, maxTurns }) {
  const supabase = getSupabaseClient();
  let stepOrder = 0;
  let currentTurn = 0;
  let loopIteration = 0;
  let lastWriterDraft = '';
  let parsedPlan = null;

  const nextStep = () => {
    stepOrder += 1;
    return stepOrder;
  };

  const updateRunProgress = async (fields) => {
    const { data, error } = await supabase
      .from('agent_runs')
      .update(fields)
      .eq('id', runId)
      .select('*')
      .single();
    if (!error && data) {
      emitSseEvent(runId, 'run_state', {
        id: data.id,
        status: data.status,
        current_turn: data.current_turn,
        max_turns: data.max_turns,
        plan_json: data.plan_json,
      });
    }
  };

  try {
    await recordTrace({
      runId,
      stepOrder: nextStep(),
      agentName: 'orchestrator',
      eventType: 'PLAN',
      payload: {
        message: 'Initializing @google/adk SequentialAgent + LoopAgent pipeline...',
        goal,
        max_turns: maxTurns,
      },
    });

    const modelCandidates = [
      ...new Set([
        env.GEMINI_MODEL,
        'gemini-3-flash-preview',
        'gemini-3.5-flash-lite',
        'gemini-3.1-flash-lite',
        'gemini-3.8-flash',
      ]),
    ];
    let attemptIndex = 0;

    const finalSession = await withRetry(
      async () => {
        const modelName = modelCandidates[Math.min(attemptIndex, modelCandidates.length - 1)];
        attemptIndex += 1;
        currentTurn = 0;
        loopIteration = 0;
        lastWriterDraft = '';
        parsedPlan = null;

        const { runner, sessionService } = createWorkflowRunner({ maxTurns, modelName });
        const sessionId = `run_${runId}_${Date.now()}`;

        await sessionService.createSession({
          appName: APP_NAME,
          userId,
          sessionId,
          state: {
            user_id: userId,
            run_id: runId,
            plan: '',
            research_notes: '',
            current_draft: '',
            review_feedback: 'None yet (initial draft pass).',
          },
        });

        const events = runner.runAsync({
          userId,
          sessionId,
          newMessage: {
            role: 'user',
            parts: [{ text: goal }],
          },
        });

        let seenPlanner = false;
        let seenResearcher = false;

        for await (const event of events) {
          if (event.errorCode || event.errorMessage) {
            const agentLabel = normalizeAgentName(event.author);
            const adkErr = new Error(
              `[${agentLabel}] Model error (${event.errorCode || 'UNKNOWN'}): ${
                event.errorMessage || 'Unknown ADK model error'
              }`
            );
            const parsedCode = Number(event.errorCode);
            if (!Number.isNaN(parsedCode) && parsedCode > 0) {
              adkErr.statusCode = parsedCode;
            }
            throw adkErr;
          }

          const agentName = normalizeAgentName(event.author);
          const fnCalls = getFunctionCalls(event);
          const fnResponses = getFunctionResponses(event);
          const text = stringifyContent(event)?.trim() || '';

          if (agentName === 'planner' && !seenPlanner) {
            seenPlanner = true;
            currentTurn = Math.min(maxTurns, currentTurn + 1);
            await updateRunProgress({ current_turn: currentTurn });
          } else if (agentName === 'researcher' && !seenResearcher) {
            seenResearcher = true;
            currentTurn = Math.min(maxTurns, currentTurn + 1);
            await updateRunProgress({ current_turn: currentTurn });
          } else if (agentName === 'writer' && text && fnCalls.length === 0) {
            loopIteration += 1;
            currentTurn = Math.min(maxTurns, currentTurn + 1);
            await updateRunProgress({ current_turn: currentTurn });
          }

          if (fnCalls.length > 0) {
            for (const fc of fnCalls) {
              await recordTrace({
                runId,
                stepOrder: nextStep(),
                agentName,
                eventType: 'TOOL_CALL',
                payload: {
                  call_id: fc.id || null,
                  tool_name: fc.name,
                  args: fc.args || {},
                  turn: currentTurn,
                },
              });
            }
          }

          if (fnResponses.length > 0) {
            for (const fr of fnResponses) {
              await recordTrace({
                runId,
                stepOrder: nextStep(),
                agentName,
                eventType: 'TOOL_RESULT',
                payload: {
                  call_id: fr.id || null,
                  tool_name: fr.name,
                  response: fr.response ?? null,
                  turn: currentTurn,
                },
              });
            }
          }

          if (text && fnCalls.length === 0 && fnResponses.length === 0) {
            if (agentName === 'planner') {
              const planObj = tryParseJson(text);
              parsedPlan = planObj || { raw_plan: text };
              await updateRunProgress({ plan_json: parsedPlan });
              await recordTrace({
                runId,
                stepOrder: nextStep(),
                agentName: 'planner',
                eventType: 'PLAN',
                payload: {
                  plan: parsedPlan,
                  turn: currentTurn,
                },
              });
            } else if (agentName === 'researcher') {
              await recordTrace({
                runId,
                stepOrder: nextStep(),
                agentName: 'researcher',
                eventType: 'TOOL_RESULT',
                payload: {
                  kind: 'research_notes',
                  summary: text,
                  turn: currentTurn,
                },
              });
            } else if (agentName === 'writer') {
              lastWriterDraft = text;
              await recordTrace({
                runId,
                stepOrder: nextStep(),
                agentName: 'writer',
                eventType: 'DRAFT',
                payload: {
                  iteration: loopIteration,
                  turn: currentTurn,
                  markdown: text,
                },
              });
            } else if (agentName === 'reviewer') {
              const reviewObj = tryParseJson(text) || {
                approved: Boolean(event.actions?.escalate),
                score: event.actions?.escalate ? 8 : 6,
                feedback: text,
              };
              await recordTrace({
                runId,
                stepOrder: nextStep(),
                agentName: 'reviewer',
                eventType: 'CRITIQUE',
                payload: {
                  iteration: loopIteration,
                  turn: currentTurn,
                  approved: Boolean(reviewObj.approved),
                  score: Number(reviewObj.score) || 0,
                  feedback: String(reviewObj.feedback || text),
                  escalated: Boolean(event.actions?.escalate),
                },
              });
            }
          }
        }

        return await sessionService.getSession({
          appName: APP_NAME,
          userId,
          sessionId,
        });
      },
      {
        maxRetries: 2,
        baseDelayMs: 1000,
        onRetry: async (attempt, err) => {
          await recordTrace({
            runId,
            stepOrder: nextStep(),
            agentName: 'orchestrator',
            eventType: 'ERROR',
            payload: {
              message: `Transient ADK runner error (retry ${attempt}/2): ${err.message}`,
              retrying: true,
            },
          });
        },
      }
    );

    const stateDraft = finalSession?.state?.current_draft;
    const finalOutput =
      (typeof stateDraft === 'string' && stateDraft.trim()) ||
      lastWriterDraft ||
      'No draft output was produced.';

    // Mandatory Human-in-the-Loop Gate: DO NOT auto-publish.
    const awaitingRun = await withRetry(
      async () => {
        const { data, error: updateErr } = await supabase
          .from('agent_runs')
          .update({
            status: 'AWAITING_APPROVAL',
            current_turn: currentTurn,
            plan_json: parsedPlan,
            final_output: finalOutput,
          })
          .eq('id', runId)
          .select('*')
          .single();

        if (updateErr) throw updateErr;
        return data;
      },
      { maxRetries: 2, baseDelayMs: 600 }
    );

    await recordTrace({
      runId,
      stepOrder: nextStep(),
      agentName: 'orchestrator',
      eventType: 'APPROVAL_GATE',
      payload: {
        status: 'AWAITING_APPROVAL',
        message:
          'Draft-Review loop finished. Execution paused at Human-in-the-Loop gate awaiting explicit approval to run publish_artifact_tool.',
      },
    });

    emitSseEvent(runId, 'approval_required', {
      run: awaitingRun,
    });
  } catch (err) {
    console.error(`[Workflow Error for run ${runId}]`, err);
    await recordTrace({
      runId,
      stepOrder: nextStep(),
      agentName: 'orchestrator',
      eventType: 'ERROR',
      payload: {
        message: err.message || 'Multi-agent execution failed.',
        retrying: false,
      },
    });

    const { data: failedRun } = await supabase
      .from('agent_runs')
      .update({
        status: 'FAILED',
        current_turn: currentTurn,
        plan_json: parsedPlan,
      })
      .eq('id', runId)
      .select('*')
      .single();

    emitSseEvent(runId, 'run_failed', {
      run: failedRun || { id: runId, status: 'FAILED' },
      error: err.message || 'Multi-agent execution failed.',
    });
  }
}

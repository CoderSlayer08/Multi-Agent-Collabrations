import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Play,
  Sparkles,
  Loader2,
  AlertCircle,
  HelpCircle,
  CheckCircle2,
  Terminal,
  FileOutput,
} from 'lucide-react';
import { api, subscribeToRunStream } from '../services/api.js';
import { TraceTimeline } from '../components/TraceTimeline.jsx';
import { ApprovalGate } from '../components/ApprovalGate.jsx';
import { MarkdownViewer } from '../components/MarkdownViewer.jsx';
import { RunStatusBadge } from '../components/AgentBadge.jsx';

const PRESET_SCENARIOS = [
  {
    label: 'Tech Stack & Cost Comparison',
    goal: 'Compare Supabase PostgreSQL vs AWS RDS PostgreSQL for a 50,000 MAU SaaS application. Research pricing tiers, calculate 3-year Total Cost of Ownership (TCO) assuming $25/mo vs $140/mo managed base + $2,500 migration cost, and produce an executive recommendation brief.',
  },
  {
    label: 'Product Launch Strategy Brief',
    goal: 'Create a Q3 B2B Developer Platform launch strategy brief for an AI API observability tool. Research competitor positioning (LangSmith, Helicone, Datadog LLM), estimate customer acquisition ROI for a $15,000 launch budget yielding $48,000 ARR, and structure a 6-week launch roadmap.',
  },
  {
    label: 'Cloud AI Model ROI Analysis',
    goal: 'Evaluate deploying Gemini 2.5 Flash for automated support ticket triage handling 120,000 tickets/year. Compare against a $42,000/year manual triage baseline, calculate projected ROI and cost savings, and outline implementation risks and guardrails.',
  },
];

export function StudioDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [goal, setGoal] = useState('');
  const [maxTurns, setMaxTurns] = useState(6);
  const [activeRun, setActiveRun] = useState(null);
  const [traces, setTraces] = useState([]);
  const [publishedArtifact, setPublishedArtifact] = useState(null);
  const [isLaunching, setIsLaunching] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [uncertainPrompt, setUncertainPrompt] = useState(null);

  const unsubscribeRef = useRef(null);

  const closeStream = useCallback(() => {
    if (unsubscribeRef.current) {
      unsubscribeRef.current();
      unsubscribeRef.current = null;
    }
  }, []);

  const attachSse = useCallback(
    (runId) => {
      closeStream();
      unsubscribeRef.current = subscribeToRunStream(runId, {
        onRunState: (state) => {
          setActiveRun((prev) => (prev ? { ...prev, ...state } : state));
        },
        onTrace: (trace) => {
          setTraces((prev) => {
            const exists = prev.some(
              (t) =>
                (trace.id && t.id === trace.id) ||
                (t.step_order === trace.step_order && t.event_type === trace.event_type)
            );
            if (exists) return prev;
            return [...prev, trace].sort((a, b) => a.step_order - b.step_order);
          });
        },
        onApprovalRequired: ({ run }) => {
          setActiveRun(run);
          closeStream();
        },
        onRunCompleted: ({ run, artifact }) => {
          setActiveRun(run);
          if (artifact) setPublishedArtifact(artifact);
          closeStream();
        },
        onRunFailed: ({ run, error }) => {
          setActiveRun(run);
          if (error) setErrorMsg(error);
          closeStream();
        },
        onRunRejected: ({ run }) => {
          setActiveRun(run);
          closeStream();
        },
      });
    },
    [closeStream]
  );

  // Load run if ?runId=... is present in URL
  useEffect(() => {
    const paramRunId = searchParams.get('runId');
    if (!paramRunId) return;

    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get(`/runs/${paramRunId}`);
        if (cancelled) return;
        setActiveRun(data.run);
        setTraces(data.traces || []);
        setPublishedArtifact(data.artifact || null);
        setGoal(data.run.goal || '');
        if (data.run.status === 'RUNNING') {
          attachSse(data.run.id);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err.response?.data?.message || 'Could not load requested run.');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [searchParams, attachSse]);

  useEffect(() => () => closeStream(), [closeStream]);

  const handleLaunch = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setUncertainPrompt(null);
    setPublishedArtifact(null);
    setIsLaunching(true);

    try {
      const { data } = await api.post('/runs', {
        goal,
        max_turns: maxTurns,
      });
      setActiveRun(data.run);
      setTraces([]);
      setSearchParams({ runId: data.run.id });
      attachSse(data.run.id);
    } catch (err) {
      const resp = err.response?.data;
      if (err.response?.status === 422 && resp?.error === 'UNCERTAIN_INPUT') {
        setUncertainPrompt({
          message: resp.message,
          questions: resp.clarifying_questions || [],
        });
      } else {
        setErrorMsg(resp?.message || 'Failed to launch agent workflow.');
      }
    } finally {
      setIsLaunching(false);
    }
  };

  const handleApprove = async ({ title, content_markdown }) => {
    if (!activeRun) return;
    setIsApproving(true);
    setErrorMsg('');
    try {
      const { data } = await api.post(`/runs/${activeRun.id}/approve`, {
        title,
        content_markdown,
      });
      setActiveRun(data.run);
      setPublishedArtifact(data.artifact);
      // Refresh full traces to capture publish_artifact_tool call/result
      const refreshed = await api.get(`/runs/${activeRun.id}`);
      setTraces(refreshed.data.traces || []);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to approve and publish artifact.');
    } finally {
      setIsApproving(false);
    }
  };

  const handleReject = async (reason) => {
    if (!activeRun) return;
    setIsApproving(true);
    setErrorMsg('');
    try {
      const { data } = await api.post(`/runs/${activeRun.id}/reject`, { reason });
      setActiveRun(data.run);
      const refreshed = await api.get(`/runs/${activeRun.id}`);
      setTraces(refreshed.data.traces || []);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to reject run.');
    } finally {
      setIsApproving(false);
    }
  };

  const handleReset = () => {
    closeStream();
    setActiveRun(null);
    setTraces([]);
    setPublishedArtifact(null);
    setErrorMsg('');
    setUncertainPrompt(null);
    setSearchParams({});
  };

  const isRunning = activeRun?.status === 'RUNNING';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Goal Input Panel */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h1 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-400" />
              Multi-Agent Workflow Studio
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Orchestrates <code className="text-indigo-300">Planner</code> &rarr;{' '}
              <code className="text-amber-300">Researcher</code> &rarr;{' '}
              <code className="text-violet-300">Writer / Reviewer Loop</code> with HITL publish gate.
            </p>
          </div>
          {activeRun && (
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-mono text-slate-400">
                Turn {activeRun.current_turn ?? 0} / {activeRun.max_turns ?? maxTurns}
              </span>
              <RunStatusBadge status={activeRun.status} />
              <button
                type="button"
                onClick={handleReset}
                className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer"
              >
                New Run
              </button>
            </div>
          )}
        </div>

        {/* Preset Scenario Chips */}
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <span className="text-xs text-slate-400 font-medium">Presets:</span>
          {PRESET_SCENARIOS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={isRunning || isLaunching}
              onClick={() => {
                setGoal(preset.goal);
                setUncertainPrompt(null);
                setErrorMsg('');
              }}
              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition disabled:opacity-50 cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleLaunch} className="space-y-3">
          <textarea
            rows={3}
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="Describe your research, comparison, or strategy goal in detail..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 resize-y"
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <label className="text-xs font-medium text-slate-400">
                Max Turns Guardrail:
              </label>
              <select
                value={maxTurns}
                onChange={(e) => setMaxTurns(Number(e.target.value))}
                disabled={isRunning || isLaunching}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                <option value={3}>3 turns (1 review loop)</option>
                <option value={4}>4 turns (2 review loops)</option>
                <option value={5}>5 turns (3 review loops)</option>
                <option value={6}>6 turns (4 review loops - default)</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={isLaunching || isRunning}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-950/50 transition disabled:opacity-50 cursor-pointer"
            >
              {isLaunching || isRunning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {isRunning ? 'Agents Collaborating...' : 'Starting ADK Runner...'}
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  Run Multi-Agent Workflow
                </>
              )}
            </button>
          </div>
        </form>

        {uncertainPrompt && (
          <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
            <div className="flex items-center gap-2 font-semibold text-amber-300 mb-1.5">
              <HelpCircle className="w-4 h-4" />
              Clarification Needed Before Starting ADK Runner
            </div>
            <p className="text-xs text-slate-300 mb-2">{uncertainPrompt.message}</p>
            <ul className="list-disc pl-5 space-y-1 text-xs text-amber-100/90">
              {uncertainPrompt.questions.map((q, idx) => (
                <li key={idx}>{q}</li>
              ))}
            </ul>
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {/* HITL Approval Gate Banner */}
      <ApprovalGate
        run={activeRun}
        onApprove={handleApprove}
        onReject={handleReject}
        isSubmitting={isApproving}
      />

      {publishedArtifact && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-emerald-200">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>
              Published to Supabase <code className="font-mono text-xs">published_artifacts</code>:{' '}
              <strong>{publishedArtifact.title}</strong>
            </span>
          </div>
          <span className="text-xs font-mono text-emerald-300/80 hidden sm:inline">
            ID: {publishedArtifact.id.slice(0, 8)}...
          </span>
        </div>
      )}

      {/* Split Workspace: Live Trace Timeline + Output Viewer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <Terminal className="w-4 h-4 text-indigo-400" />
              Live ADK Execution Trace
            </h2>
            <span className="text-xs font-mono text-slate-500">{traces.length} events</span>
          </div>
          <TraceTimeline
            traces={traces}
            maxTurns={activeRun?.max_turns || maxTurns}
            isRunning={isRunning}
          />
        </div>

        <div className="lg:col-span-6 space-y-3 lg:sticky lg:top-20">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <FileOutput className="w-4 h-4 text-emerald-400" />
              Final Deliverable (Markdown)
            </h2>
            {activeRun?.status && <RunStatusBadge status={activeRun.status} />}
          </div>
          <MarkdownViewer
            content={publishedArtifact?.content_markdown || activeRun?.final_output}
            title={publishedArtifact?.title || activeRun?.goal || 'agentforge-deliverable'}
          />
        </div>
      </div>
    </div>
  );
}

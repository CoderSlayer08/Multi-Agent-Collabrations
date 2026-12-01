import { useState } from 'react';
import {
  Wrench,
  CheckCircle2,
  AlertTriangle,
  ListChecks,
  FileEdit,
  MessageSquareWarning,
  ShieldAlert,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { AgentBadge } from './AgentBadge.jsx';

function JsonBlock({ data, label = 'Payload' }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 text-xs font-mono text-slate-400 hover:text-slate-200 cursor-pointer"
      >
        {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        {label}
      </button>
      {open && (
        <pre className="mt-1.5 rounded-lg bg-slate-950 border border-slate-800 p-3 text-xs text-slate-300 overflow-x-auto max-h-72">
          {typeof data === 'string' ? data : JSON.stringify(data, null, 2)}
        </pre>
      )}
    </div>
  );
}

function TraceCard({ trace, maxTurns }) {
  const { event_type, agent_name, payload = {}, step_order, created_at } = trace;
  const timeLabel = created_at
    ? new Date(created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '';

  const renderBody = () => {
    if (event_type === 'PLAN' && payload.plan) {
      const plan = payload.plan;
      return (
        <div className="space-y-2.5 text-sm">
          {plan.goal_summary && (
            <p className="text-slate-200 font-medium">{plan.goal_summary}</p>
          )}
          {Array.isArray(plan.research_steps) && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Planned Tool Steps
              </div>
              {plan.research_steps.map((s, idx) => (
                <div
                  key={idx}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 rounded-lg bg-slate-950/70 border border-slate-800 px-3 py-2 text-xs"
                >
                  <span className="text-slate-200">
                    <span className="text-sky-400 font-mono mr-1.5">#{s.step || idx + 1}</span>
                    {s.query_or_input}
                  </span>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-sky-500/10 text-sky-300 border border-sky-500/20 shrink-0">
                    {s.tool}
                  </span>
                </div>
              ))}
            </div>
          )}
          <JsonBlock data={plan} label="Inspect Full Plan JSON" />
        </div>
      );
    }

    if (event_type === 'PLAN') {
      return <p className="text-sm text-slate-300">{payload.message || 'Workflow initialized.'}</p>;
    }

    if (event_type === 'TOOL_CALL') {
      return (
        <div className="text-sm">
          <div className="flex items-center gap-2 text-amber-300 font-mono text-xs">
            <Wrench className="w-3.5 h-3.5" />
            <span>Calling {payload.tool_name}</span>
          </div>
          <JsonBlock data={payload.args} label="View Tool Arguments (JSON)" />
        </div>
      );
    }

    if (event_type === 'TOOL_RESULT') {
      if (payload.kind === 'research_notes') {
        return (
          <div className="text-sm text-slate-300">
            <div className="text-xs font-semibold text-amber-300 mb-1">
              Synthesized Research Notes Saved to session.state.research_notes
            </div>
            <p className="text-xs text-slate-400 line-clamp-4 whitespace-pre-wrap">
              {payload.summary}
            </p>
            <JsonBlock data={payload.summary} label="Expand Full Research Notes" />
          </div>
        );
      }
      return (
        <div className="text-sm">
          <div className="flex items-center gap-2 text-emerald-300 font-mono text-xs">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Observation from {payload.tool_name}</span>
          </div>
          <JsonBlock data={payload.response} label="View Returned Observation" />
        </div>
      );
    }

    if (event_type === 'DRAFT') {
      return (
        <div className="text-sm">
          <div className="flex items-center gap-2 text-violet-300 text-xs font-medium">
            <FileEdit className="w-3.5 h-3.5" />
            <span>
              Draft Iteration {payload.iteration || 1} saved to{' '}
              <code className="font-mono">session.state.current_draft</code>
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-400 line-clamp-3 whitespace-pre-wrap">
            {payload.markdown}
          </p>
          <JsonBlock data={payload.markdown} label="Preview Draft Markdown" />
        </div>
      );
    }

    if (event_type === 'CRITIQUE') {
      const approved = Boolean(payload.approved);
      return (
        <div
          className={`rounded-lg border p-3 text-sm ${
            approved
              ? 'border-emerald-500/30 bg-emerald-500/5'
              : 'border-amber-500/30 bg-amber-500/5'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-2">
              <MessageSquareWarning
                className={`w-4 h-4 ${approved ? 'text-emerald-400' : 'text-amber-400'}`}
              />
              <span className="font-semibold text-slate-100">
                Score: {payload.score ?? '?'}/10
              </span>
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                  approved
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {approved ? 'Approved (exit_loop escalated)' : 'Revision Requested'}
              </span>
            </div>
            {payload.turn ? (
              <span className="text-xs font-mono text-slate-400">
                Turn {payload.turn} / {maxTurns || 6}
              </span>
            ) : null}
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">{payload.feedback}</p>
        </div>
      );
    }

    if (event_type === 'APPROVAL_GATE') {
      return (
        <div className="flex items-start gap-2 text-xs text-amber-200">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>{payload.message || payload.reason || `Decision: ${payload.decision}`}</span>
        </div>
      );
    }

    if (event_type === 'ERROR') {
      return (
        <div className="flex items-start gap-2 text-xs text-rose-300">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{payload.message}</span>
        </div>
      );
    }

    return <JsonBlock data={payload} label="View Event Data" />;
  };

  return (
    <div className="relative pl-6 pb-5 last:pb-0">
      <div className="absolute left-2 top-2 bottom-0 w-px bg-slate-800" />
      <div className="absolute left-0.5 top-1.5 w-3 h-3 rounded-full border-2 border-slate-900 bg-indigo-500" />

      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 hover:border-slate-700 transition">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-slate-500">#{step_order}</span>
            <AgentBadge agentName={agent_name} />
            <span className="text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-slate-800 text-slate-300">
              {event_type}
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
            {payload.turn ? (
              <span>
                Turn {payload.turn}/{maxTurns || 6}
              </span>
            ) : null}
            {timeLabel && <span>{timeLabel}</span>}
          </div>
        </div>
        {renderBody()}
      </div>
    </div>
  );
}

export function TraceTimeline({ traces, maxTurns, isRunning }) {
  if (!traces || traces.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center">
        <ListChecks className="w-8 h-8 text-slate-600 mx-auto mb-2" />
        <p className="text-sm text-slate-400">
          {isRunning
            ? 'Connecting to @google/adk SSE stream...'
            : 'Launch a workflow goal to inspect live Planner, Researcher, Writer, and Reviewer steps.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      {traces.map((trace) => (
        <TraceCard key={trace.id || trace.step_order} trace={trace} maxTurns={maxTurns} />
      ))}
    </div>
  );
}

import { Compass, Search, PenTool, ShieldCheck, Cpu } from 'lucide-react';

const AGENT_STYLES = {
  planner: {
    label: 'Planner',
    bg: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    dot: 'bg-sky-400',
    Icon: Compass,
  },
  researcher: {
    label: 'Researcher',
    bg: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    dot: 'bg-amber-400',
    Icon: Search,
  },
  writer: {
    label: 'Writer',
    bg: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    dot: 'bg-violet-400',
    Icon: PenTool,
  },
  reviewer: {
    label: 'Reviewer',
    bg: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    dot: 'bg-emerald-400',
    Icon: ShieldCheck,
  },
  orchestrator: {
    label: 'Orchestrator',
    bg: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    dot: 'bg-indigo-400',
    Icon: Cpu,
  },
};

export function AgentBadge({ agentName }) {
  const key = String(agentName || 'orchestrator').toLowerCase();
  const cfg = AGENT_STYLES[key] || AGENT_STYLES.orchestrator;
  const Icon = cfg.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${cfg.bg}`}
    >
      <Icon className="w-3.5 h-3.5" />
      {cfg.label}
    </span>
  );
}

const STATUS_STYLES = {
  RUNNING: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  AWAITING_APPROVAL: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  COMPLETED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  REJECTED: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  FAILED: 'bg-red-500/15 text-red-300 border-red-500/30',
};

export function RunStatusBadge({ status }) {
  const style = STATUS_STYLES[status] || 'bg-slate-800 text-slate-300 border-slate-700';
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold tracking-wide border ${style}`}
    >
      {status === 'RUNNING' && (
        <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-ping" />
      )}
      {status}
    </span>
  );
}

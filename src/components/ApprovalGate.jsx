import { useState } from 'react';
import { ShieldAlert, CheckCircle2, XCircle, Loader2 } from 'lucide-react';

export function ApprovalGate({ run, onApprove, onReject, isSubmitting }) {
  const defaultTitle = (() => {
    const match = String(run?.final_output || '').match(/^#\s+(.+)$/m);
    if (match?.[1]) return match[1].trim().slice(0, 140);
    return String(run?.goal || 'AgentForge Report').slice(0, 140);
  })();

  const [title, setTitle] = useState(defaultTitle);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);

  if (!run || run.status !== 'AWAITING_APPROVAL') return null;

  return (
    <div className="rounded-xl border border-amber-500/40 bg-gradient-to-br from-amber-500/10 via-slate-900 to-slate-900 p-5 shadow-lg shadow-amber-950/20">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-amber-200">
                Human-in-the-Loop Approval Gate
              </h3>
              <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                publish_artifact_tool paused
              </span>
            </div>
            <p className="text-sm text-slate-300 mt-1">
              The ADK workflow finished drafting &amp; reviewing. Inspect the Markdown output below
              before executing the irreversible publish write to Supabase{' '}
              <code className="text-amber-200 bg-slate-800 px-1.5 py-0.5 rounded text-xs">
                published_artifacts
              </code>
              .
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
        <div className="lg:col-span-6">
          <label className="block text-xs font-medium text-slate-400 mb-1">
            Artifact Publication Title
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={isSubmitting}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
            placeholder="Report title..."
          />
        </div>
        <div className="lg:col-span-6 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => setShowRejectBox((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 transition disabled:opacity-50 cursor-pointer"
          >
            <XCircle className="w-4 h-4" />
            Reject Draft
          </button>
          <button
            type="button"
            disabled={isSubmitting || title.trim().length < 3}
            onClick={() => onApprove({ title: title.trim(), content_markdown: run.final_output })}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-950/50 transition disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            Approve &amp; Publish to Supabase
          </button>
        </div>
      </div>

      {showRejectBox && (
        <div className="mt-4 pt-4 border-t border-slate-800 flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Optional rejection reason (logged to agent_traces)..."
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-rose-400"
          />
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => onReject(rejectReason.trim())}
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-rose-600 hover:bg-rose-500 text-white transition disabled:opacity-50 cursor-pointer"
          >
            Confirm Reject
          </button>
        </div>
      )}
    </div>
  );
}

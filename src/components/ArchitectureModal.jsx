import { X, Cpu, ArrowRight, RotateCw, ShieldAlert, Database } from 'lucide-react';

export function ArchitectureModal({ open, onClose }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 sticky top-0 bg-slate-900 z-10">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-5 h-5 text-indigo-400" />
            <h2 className="text-lg font-semibold text-slate-100">
              @google/adk Multi-Agent Architecture
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 text-sm text-slate-300">
          <div>
            <h3 className="text-base font-semibold text-slate-100 mb-2">
              Why Multi-Agent Specialization Outperforms a Single Prompt
            </h3>
            <p className="text-slate-400 leading-relaxed">
              A single monolithic prompt conflates planning, live tool retrieval, long-form
              synthesis, and quality verification—leading to hallucinated figures, skipped tools,
              and inconsistent structure. AgentForge Studio isolates each responsibility inside a
              deterministic <code className="text-indigo-300">SequentialAgent</code> +{' '}
              <code className="text-indigo-300">LoopAgent</code> pipeline backed by shared{' '}
              <code className="text-indigo-300">session.state</code>.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950 p-5">
            <div className="text-xs font-mono uppercase tracking-wider text-indigo-400 mb-4">
              Execution Topology (SequentialAgent &rarr; LoopAgent &rarr; HITL Gate)
            </div>

            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
              <div className="flex-1 rounded-lg border border-sky-500/30 bg-sky-500/10 p-3">
                <div className="font-semibold text-sky-300">1. Planner (LlmAgent)</div>
                <div className="text-xs text-slate-400 mt-1">
                  Decomposes goal into structured JSON plan &amp; assigns tools.
                </div>
                <div className="mt-2 text-[11px] font-mono text-sky-200">
                  outputKey: session.state.plan
                </div>
              </div>

              <ArrowRight className="w-5 h-5 text-slate-600 hidden md:block shrink-0" />

              <div className="flex-1 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
                <div className="font-semibold text-amber-300">2. Researcher (LlmAgent)</div>
                <div className="text-xs text-slate-400 mt-1">
                  Calls <code>web_search_tool</code>, <code>supabase_knowledge_tool</code>,{' '}
                  <code>data_calculator_tool</code>.
                </div>
                <div className="mt-2 text-[11px] font-mono text-amber-200">
                  outputKey: research_notes
                </div>
              </div>

              <ArrowRight className="w-5 h-5 text-slate-600 hidden md:block shrink-0" />

              <div className="flex-[1.3] rounded-lg border border-violet-500/40 bg-violet-500/10 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-violet-300">3. draft_review_loop</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-violet-200">
                    <RotateCw className="w-3 h-3" /> LoopAgent (max 4)
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded bg-slate-900/90 border border-slate-800 p-2">
                    <div className="font-semibold text-violet-300">Writer</div>
                    <div className="text-[11px] text-slate-400">Drafts Markdown</div>
                  </div>
                  <div className="rounded bg-slate-900/90 border border-slate-800 p-2">
                    <div className="font-semibold text-emerald-300">Reviewer</div>
                    <div className="text-[11px] text-slate-400">
                      Scores 1-10 &amp; calls <code>exit_loop</code> if &ge; 8
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-amber-300 text-xs">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>
                  <strong>HITL Gate:</strong> Workflow pauses at{' '}
                  <code>AWAITING_APPROVAL</code>. Only user approval executes{' '}
                  <code>publish_artifact_tool</code>.
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-emerald-300 text-xs font-mono">
                <Database className="w-3.5 h-3.5" />
                Supabase PostgreSQL
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="font-semibold text-slate-200 mb-1.5">4 Real ADK FunctionTools</div>
              <ul className="space-y-1 text-slate-400 list-disc pl-4">
                <li>
                  <code>web_search_tool</code>: Tavily API + DuckDuckGo/Wikipedia fallback
                </li>
                <li>
                  <code>supabase_knowledge_tool</code>: Queries past reports in PostgreSQL
                </li>
                <li>
                  <code>data_calculator_tool</code>: Safe parser for ROI, CAGR, TCO, stats
                </li>
                <li>
                  <code>publish_artifact_tool</code>: HITL-gated insert into{' '}
                  <code>published_artifacts</code>
                </li>
              </ul>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="font-semibold text-slate-200 mb-1.5">Safety &amp; Reliability</div>
              <ul className="space-y-1 text-slate-400 list-disc pl-4">
                <li>Strict turn cap (max 6 turns / 4 loop iterations)</li>
                <li>Exponential backoff retries (up to 2 retries on transient errors)</li>
                <li>Ambiguous/short input guard before starting ADK Runner</li>
                <li>JWT-authenticated SSE streaming &amp; Supabase persistence</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

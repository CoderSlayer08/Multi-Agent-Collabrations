import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  History as HistoryIcon,
  FileCheck2,
  Loader2,
  ExternalLink,
  Clock,
  ChevronRight,
} from 'lucide-react';
import { api } from '../services/api.js';
import { RunStatusBadge } from '../components/AgentBadge.jsx';
import { TraceTimeline } from '../components/TraceTimeline.jsx';
import { MarkdownViewer } from '../components/MarkdownViewer.jsx';

export function History() {
  const [tab, setTab] = useState('runs');
  const [runs, setRuns] = useState([]);
  const [artifacts, setArtifacts] = useState([]);
  const [selectedRunDetail, setSelectedRunDetail] = useState(null);
  const [selectedArtifact, setSelectedArtifact] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const [runsRes, artRes] = await Promise.all([api.get('/runs'), api.get('/artifacts')]);
        if (cancelled) return;
        const loadedRuns = runsRes.data.runs || [];
        const loadedArtifacts = artRes.data.artifacts || [];
        setRuns(loadedRuns);
        setArtifacts(loadedArtifacts);
        if (loadedArtifacts.length > 0) {
          setSelectedArtifact(loadedArtifacts[0]);
        }
        if (loadedRuns.length > 0) {
          loadRunDetail(loadedRuns[0].id);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadRunDetail = async (runId) => {
    setDetailLoading(true);
    try {
      const { data } = await api.get(`/runs/${runId}`);
      setSelectedRunDetail(data);
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100">Execution History &amp; Published Feed</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Replay persisted <code className="text-indigo-300">agent_traces</code> and inspect
            HITL-approved <code className="text-emerald-300">published_artifacts</code>.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => setTab('runs')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
              tab === 'runs'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <HistoryIcon className="w-3.5 h-3.5" />
            Agent Runs ({runs.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('artifacts')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
              tab === 'artifacts'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            Published Artifacts ({artifacts.length})
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-slate-400 text-sm gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
          Loading Supabase records...
        </div>
      ) : tab === 'runs' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-2.5">
            {runs.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
                No agent runs recorded yet. Launch a workflow in the Studio!
              </div>
            ) : (
              runs.map((r) => {
                const active = selectedRunDetail?.run?.id === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => loadRunDetail(r.id)}
                    className={`w-full text-left rounded-xl border p-4 transition cursor-pointer ${
                      active
                        ? 'border-indigo-500/60 bg-indigo-500/10'
                        : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <RunStatusBadge status={r.status} />
                      <span className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(r.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-sm text-slate-200 font-medium line-clamp-2">{r.goal}</p>
                    <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                      <span className="font-mono">
                        Turn {r.current_turn}/{r.max_turns}
                      </span>
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="lg:col-span-7 space-y-4">
            {detailLoading ? (
              <div className="flex items-center justify-center py-16 text-slate-400 text-sm gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading trace replay...
              </div>
            ) : selectedRunDetail ? (
              <>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <RunStatusBadge status={selectedRunDetail.run.status} />
                      <span className="text-xs font-mono text-slate-400">
                        {selectedRunDetail.traces.length} trace events
                      </span>
                    </div>
                    <p className="text-sm text-slate-200 mt-1.5 font-medium">
                      {selectedRunDetail.run.goal}
                    </p>
                  </div>
                  <Link
                    to={`/?runId=${selectedRunDetail.run.id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30"
                  >
                    Open in Studio
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {selectedRunDetail.run.final_output && (
                  <MarkdownViewer
                    content={selectedRunDetail.run.final_output}
                    title={selectedRunDetail.artifact?.title || selectedRunDetail.run.goal}
                  />
                )}

                <TraceTimeline
                  traces={selectedRunDetail.traces}
                  maxTurns={selectedRunDetail.run.max_turns}
                  isRunning={false}
                />
              </>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 space-y-2.5">
            {artifacts.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
                No published artifacts yet. Approve a completed draft in the Studio to publish!
              </div>
            ) : (
              artifacts.map((art) => {
                const active = selectedArtifact?.id === art.id;
                return (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => setSelectedArtifact(art)}
                    className={`w-full text-left rounded-xl border p-4 transition cursor-pointer ${
                      active
                        ? 'border-emerald-500/50 bg-emerald-500/10'
                        : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-100 line-clamp-2">
                      {art.title}
                    </div>
                    <div className="mt-2 text-[11px] font-mono text-slate-400">
                      Published {new Date(art.published_at).toLocaleString()}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="lg:col-span-8">
            {selectedArtifact && (
              <MarkdownViewer
                content={selectedArtifact.content_markdown}
                title={selectedArtifact.title}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

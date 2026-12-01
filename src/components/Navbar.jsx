import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bot, History, Layers, LogOut, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { ArchitectureModal } from './ArchitectureModal.jsx';

export function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [archOpen, setArchOpen] = useState(false);

  const navLinkClass = (path) =>
    `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
      location.pathname === path
        ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/30'
        : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
    }`;

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-800 bg-slate-950/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2.5 group">
              <div className="p-2 rounded-xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-400 group-hover:bg-indigo-600/30 transition">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-100 tracking-tight flex items-center gap-1.5">
                  AgentForge Studio
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-indigo-300 border border-slate-700">
                    ADK
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 hidden sm:block">
                  Multi-Agent Collaboration Platform
                </div>
              </div>
            </Link>

            {user && (
              <nav className="flex items-center gap-1.5">
                <Link to="/" className={navLinkClass('/')}>
                  <Sparkles className="w-4 h-4" />
                  Studio
                </Link>
                <Link to="/history" className={navLinkClass('/history')}>
                  <History className="w-4 h-4" />
                  History &amp; Published
                </Link>
              </nav>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setArchOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 transition cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-indigo-400" />
              <span className="hidden sm:inline">Architecture</span>
            </button>

            {user && (
              <div className="flex items-center gap-3 pl-3 border-l border-slate-800">
                <div className="text-right hidden md:block">
                  <div className="text-xs font-medium text-slate-200">{user.full_name}</div>
                  <div className="text-[11px] text-slate-400">{user.email}</div>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  title="Sign out"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-rose-300 hover:bg-rose-500/10 border border-slate-800 transition cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <ArchitectureModal open={archOpen} onClose={() => setArchOpen(false)} />
    </>
  );
}

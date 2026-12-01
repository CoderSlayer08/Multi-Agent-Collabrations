import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bot, LogIn, Loader2, AlertCircle, KeyRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const DEMO_EMAIL = 'demo@agentforge.studio';
const DEMO_PASS = 'DemoPass123!';

export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to sign in. Check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASS);
    setError('');
    setSubmitting(true);
    try {
      await login(DEMO_EMAIL, DEMO_PASS);
      navigate('/');
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Demo sign-in failed. Ensure Supabase schema.sql is applied and the server restarted.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 rounded-xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-400">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-100">Sign in to AgentForge</h1>
            <p className="text-xs text-slate-400">Access your multi-agent workspace &amp; traces</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="developer@company.com"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition disabled:opacity-50 cursor-pointer"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
            Sign In
          </button>
        </form>

        {/* Demo Verification Credentials Box */}
        <div className="mt-5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3.5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
              <KeyRound className="w-3.5 h-3.5" />
              Demo Account (For Verification)
            </span>
          </div>
          <div className="text-xs font-mono text-slate-300 space-y-0.5 mb-2.5">
            <div>
              <span className="text-slate-400">Email:</span> {DEMO_EMAIL}
            </div>
            <div>
              <span className="text-slate-400">Password:</span> {DEMO_PASS}
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={handleDemoLogin}
            className="w-full rounded-lg border border-indigo-400/40 bg-indigo-600/25 hover:bg-indigo-600/40 px-3 py-1.5 text-xs font-semibold text-indigo-200 transition disabled:opacity-50 cursor-pointer"
          >
            Fill &amp; Sign In as Demo User
          </button>
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">
          Need an account?{' '}
          <Link to="/register" className="text-indigo-400 hover:text-indigo-300 font-medium">
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}

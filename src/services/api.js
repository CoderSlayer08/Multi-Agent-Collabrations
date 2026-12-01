import axios from 'axios';

const rawApiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const API_BASE_URL = rawApiUrl
  ? rawApiUrl.endsWith('/api')
    ? rawApiUrl
    : `${rawApiUrl}/api`
  : '/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('agentforge_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('agentforge_token');
      localStorage.removeItem('agentforge_user');
    }
    return Promise.reject(error);
  }
);

export function subscribeToRunStream(runId, handlers = {}) {
  const token = localStorage.getItem('agentforge_token');
  const base = API_BASE_URL.endsWith('/') ? API_BASE_URL.slice(0, -1) : API_BASE_URL;
  const url = `${base}/runs/${encodeURIComponent(runId)}/stream?token=${encodeURIComponent(token || '')}`;

  const eventSource = new EventSource(url);

  const forward = (eventName, cb) => {
    if (!cb) return;
    eventSource.addEventListener(eventName, (event) => {
      try {
        const parsed = JSON.parse(event.data);
        cb(parsed);
      } catch {
        cb({ raw: event.data });
      }
    });
  };

  forward('run_state', handlers.onRunState);
  forward('trace', handlers.onTrace);
  forward('approval_required', handlers.onApprovalRequired);
  forward('run_completed', handlers.onRunCompleted);
  forward('run_failed', handlers.onRunFailed);
  forward('run_rejected', handlers.onRunRejected);

  eventSource.onerror = (err) => {
    if (handlers.onError) {
      handlers.onError(err);
    }
  };

  return () => {
    eventSource.close();
  };
}

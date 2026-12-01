import dns from 'node:dns';
import express from 'express';
import cors from 'cors';

dns.setDefaultResultOrder('ipv4first');
import { env } from './config/env.js';
import { ensureDemoUser } from './config/seedDemoUser.js';
import authRoutes from './routes/authRoutes.js';
import agentRoutes from './routes/agentRoutes.js';
import { errorHandler } from './middleware/errorHandler.js';

const app = express();

const allowedOrigins = env.CLIENT_URL.split(',').map((o) => o.trim()).filter(Boolean);

const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(null, true);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'agentforge-studio-server',
    integrations: {
      supabase: env.isSupabaseConfigured,
      gemini: env.isGeminiConfigured,
      tavily: env.isTavilyConfigured,
    },
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api', agentRoutes);

app.use((req, res) => {
  res.status(404).json({
    error: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} not found.`,
  });
});

app.use(errorHandler);

app.listen(env.PORT, async () => {
  console.log(`[AgentForge Server] Listening on http://localhost:${env.PORT}`);
  await ensureDemoUser();
});

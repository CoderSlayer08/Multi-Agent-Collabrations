import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().default(5000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters').default('dev-insecure-jwt-secret-change-in-prod'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  SUPABASE_URL: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
  GEMINI_API_KEY: z.string().optional().default(''),
  GOOGLE_GENAI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().optional().default('gemini-3-flash-preview'),
  TAVILY_API_KEY: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const data = parsed.data;
const effectiveGeminiKey = data.GEMINI_API_KEY || data.GOOGLE_GENAI_API_KEY || '';

// Ensure @google/adk / @google/genai finds the key under either expected env var
if (effectiveGeminiKey && !process.env.GOOGLE_GENAI_API_KEY) {
  process.env.GOOGLE_GENAI_API_KEY = effectiveGeminiKey;
}
if (effectiveGeminiKey && !process.env.GEMINI_API_KEY) {
  process.env.GEMINI_API_KEY = effectiveGeminiKey;
}

export const env = {
  ...data,
  GEMINI_API_KEY: effectiveGeminiKey,
  isSupabaseConfigured: Boolean(data.SUPABASE_URL && data.SUPABASE_SERVICE_ROLE_KEY),
  isGeminiConfigured: Boolean(effectiveGeminiKey),
  isTavilyConfigured: Boolean(data.TAVILY_API_KEY),
};

import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';

let supabaseInstance = null;

if (env.isSupabaseConfigured) {
  supabaseInstance = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
} else {
  console.warn(
    '[Supabase] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured. Database calls will fail until configured.'
  );
}

export function getSupabaseClient() {
  if (!supabaseInstance) {
    const err = new Error(
      'Supabase is not configured. Please set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in server/.env.'
    );
    err.statusCode = 503;
    throw err;
  }
  return supabaseInstance;
}

export const supabase = supabaseInstance;

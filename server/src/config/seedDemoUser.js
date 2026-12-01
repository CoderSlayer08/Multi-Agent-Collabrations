import bcrypt from 'bcryptjs';
import { getSupabaseClient } from './supabaseClient.js';
import { env } from './env.js';

export const DEMO_USER = {
  email: 'demo@agentforge.studio',
  password: 'DemoPass123!',
  full_name: 'AgentForge Demo Reviewer',
};

export async function ensureDemoUser() {
  if (!env.isSupabaseConfigured) return;

  try {
    const supabase = getSupabaseClient();
    const { data: existing, error: lookupError } = await supabase
      .from('users')
      .select('id, email')
      .eq('email', DEMO_USER.email)
      .maybeSingle();

    if (lookupError) {
      console.warn('[Demo Seed] Could not check demo user (verify schema.sql is applied):', lookupError.message);
      return;
    }

    if (existing) {
      console.log(`[Demo Seed] Demo user ready: ${DEMO_USER.email}`);
      return;
    }

    const passwordHash = await bcrypt.hash(DEMO_USER.password, 12);
    const { error: insertError } = await supabase.from('users').insert({
      email: DEMO_USER.email,
      password_hash: passwordHash,
      full_name: DEMO_USER.full_name,
    });

    if (insertError) {
      console.warn('[Demo Seed] Failed to insert demo user:', insertError.message);
      return;
    }

    console.log(`[Demo Seed] Created demo user: ${DEMO_USER.email}`);
  } catch (err) {
    console.warn('[Demo Seed] Skipped demo user seed:', err.message);
  }
}

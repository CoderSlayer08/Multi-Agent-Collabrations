-- AgentForge Studio - Supabase PostgreSQL Schema Migration
-- Run this script in the Supabase SQL Editor or via Supabase CLI migrations.

-- Enable pgcrypto if not already enabled (gen_random_uuid is built-in on Postgres 13+)
create extension if not exists "pgcrypto";

-- ============================================================================
-- 1. USERS TABLE
-- ============================================================================
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password_hash text not null,
  full_name text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_users_email on public.users (email);

-- ============================================================================
-- 2. AGENT RUNS TABLE
-- ============================================================================
create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade not null,
  goal text not null,
  status text not null check (status in ('RUNNING', 'AWAITING_APPROVAL', 'COMPLETED', 'REJECTED', 'FAILED')),
  max_turns int not null default 6,
  current_turn int not null default 0,
  plan_json jsonb,
  final_output text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_agent_runs_user_id on public.agent_runs (user_id);
create index if not exists idx_agent_runs_status on public.agent_runs (status);
create index if not exists idx_agent_runs_created_at on public.agent_runs (created_at desc);

-- Automatically maintain updated_at timestamp
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_agent_runs_updated_at on public.agent_runs;
create trigger trg_agent_runs_updated_at
  before update on public.agent_runs
  for each row
  execute function public.set_updated_at();

-- ============================================================================
-- 3. AGENT TRACES TABLE
-- ============================================================================
create table if not exists public.agent_traces (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references public.agent_runs(id) on delete cascade not null,
  step_order int not null,
  agent_name text not null check (agent_name in ('planner', 'researcher', 'writer', 'reviewer', 'orchestrator')),
  event_type text not null check (event_type in ('PLAN', 'TOOL_CALL', 'TOOL_RESULT', 'DRAFT', 'CRITIQUE', 'APPROVAL_GATE', 'ERROR')),
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_agent_traces_run_id_step on public.agent_traces (run_id, step_order asc);

-- ============================================================================
-- 4. PUBLISHED ARTIFACTS TABLE (Target for HITL-gated publish_artifact_tool)
-- ============================================================================
create table if not exists public.published_artifacts (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references public.agent_runs(id) on delete cascade not null,
  user_id uuid references public.users(id) on delete cascade not null,
  title text not null,
  content_markdown text not null,
  published_at timestamptz not null default now()
);

create index if not exists idx_published_artifacts_user_id on public.published_artifacts (user_id);
create index if not exists idx_published_artifacts_run_id on public.published_artifacts (run_id);
create index if not exists idx_published_artifacts_published_at on public.published_artifacts (published_at desc);

-- ============================================================================
-- PRIVILEGES FOR BACKEND SERVICE ROLE
-- Explicitly grant schema and table access so service_role / sb_secret keys
-- can read and write all tables cleanly without 42501 permission denied errors.
-- ============================================================================
grant usage on schema public to service_role;
grant all on table public.users to service_role;
grant all on table public.agent_runs to service_role;
grant all on table public.agent_traces to service_role;
grant all on table public.published_artifacts to service_role;
grant all on all sequences in schema public to service_role;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- Note: The Express backend uses the Supabase service_role key, which bypasses RLS
-- after validating the user's JWT and enforcing user_id ownership in queries.
-- Enabling RLS ensures direct anon/authenticated PostgREST access is locked down.
-- ============================================================================
alter table public.users enable row level security;
alter table public.agent_runs enable row level security;
alter table public.agent_traces enable row level security;
alter table public.published_artifacts enable row level security;

-- Users: only read/update own profile if accessed via Supabase Auth JWT
drop policy if exists "Users can view own record" on public.users;
create policy "Users can view own record"
  on public.users for select
  using (auth.uid() = id);

drop policy if exists "Users can update own record" on public.users;
create policy "Users can update own record"
  on public.users for update
  using (auth.uid() = id);

-- Agent Runs: owners only
drop policy if exists "Users can manage own agent runs" on public.agent_runs;
create policy "Users can manage own agent runs"
  on public.agent_runs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Agent Traces: owners of parent run only
drop policy if exists "Users can view traces of own runs" on public.agent_traces;
create policy "Users can view traces of own runs"
  on public.agent_traces for select
  using (
    exists (
      select 1 from public.agent_runs r
      where r.id = agent_traces.run_id and r.user_id = auth.uid()
    )
  );

drop policy if exists "Users can insert traces for own runs" on public.agent_traces;
create policy "Users can insert traces for own runs"
  on public.agent_traces for insert
  with check (
    exists (
      select 1 from public.agent_runs r
      where r.id = agent_traces.run_id and r.user_id = auth.uid()
    )
  );

-- Published Artifacts: owners only for mutations, readable by owner
drop policy if exists "Users can manage own published artifacts" on public.published_artifacts;
create policy "Users can manage own published artifacts"
  on public.published_artifacts for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

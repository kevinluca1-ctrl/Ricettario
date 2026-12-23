-- Who may use the AI (docs/SUPABASE.md, "Who may use the AI"; ADR-0033).
-- One row per approved account, added by the owner in the dashboard. No row: no AI, only TheMealDB.
-- Holds no names and no addresses. 'family' means without limits.
-- Run it, and add your own account, before deploying the function that asks for it.
create table if not exists public.ai_access (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'family' check (plan in ('family')),
  created_at timestamptz not null default now()
);

alter table public.ai_access enable row level security;

-- The app and the function may only look, and only at the signed-in user's own row. Without a right to
-- write, nobody can approve themselves. The owner writes in the dashboard, where these rules do not apply.
revoke all on public.ai_access from anon, authenticated;
grant select on public.ai_access to authenticated;

drop policy if exists "own access is readable" on public.ai_access;
create policy "own access is readable" on public.ai_access
  for select to authenticated using (user_id = (select auth.uid()));

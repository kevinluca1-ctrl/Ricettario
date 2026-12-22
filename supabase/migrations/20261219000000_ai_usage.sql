-- Per-user count of AI calls, for the spending limit (docs/SUPABASE.md, "Spending limit").
-- Holds no recipe text, photos or names: only who, which kind of call, how heavy, when.
create table if not exists public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mode text not null check (mode in ('read', 'read_files', 'translate', 'dish', 'themealdb')),
  cost integer not null check (cost > 0),
  created_at timestamptz not null default now()
);

create index if not exists ai_usage_user_time on public.ai_usage (user_id, created_at desc);

alter table public.ai_usage enable row level security;

-- Newer projects do not grant API roles access by default. Policies alone are not enough.
grant select, insert on public.ai_usage to authenticated;

-- A user sees and adds only their own rows; nobody can change or delete them.
create policy "own usage is readable" on public.ai_usage
  for select to authenticated using (user_id = auth.uid());
create policy "own usage can be added" on public.ai_usage
  for insert to authenticated with check (user_id = auth.uid());

-- Lets a signed-in person delete their own account in the app (docs/SUPABASE.md; ADR-0034).
-- Run once in the SQL Editor before the first version that offers it is published.
--
-- Everything the server keeps about a person hangs on their row in auth.users: the sign-ins, the
-- count of AI calls (ai_usage) and the approval (ai_access) are deleted with it.
create or replace function public.delete_own_account()
returns void
language sql
-- Runs with the owner's rights, because no app user may touch auth.users. It takes no input: the only
-- account it can reach is the one of the sign-in that calls it.
security definer
set search_path = ''
as $$
  delete from auth.users where id = auth.uid();
$$;

revoke all on function public.delete_own_account() from public, anon, authenticated;
grant execute on function public.delete_own_account() to authenticated;

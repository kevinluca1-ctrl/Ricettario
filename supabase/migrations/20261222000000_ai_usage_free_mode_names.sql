-- New kinds of AI call no longer need a new migration each time: the function itself only
-- accepts the kinds it knows, so the table only checks that the name is a plain word.
-- Run once in the SQL Editor before deploying the function that has the mode 'ingredients'.
alter table public.ai_usage drop constraint if exists ai_usage_mode_check;
alter table public.ai_usage
  add constraint ai_usage_mode_check
  check (mode ~ '^[a-z_]{2,30}$');

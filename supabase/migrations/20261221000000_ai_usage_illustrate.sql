-- Step drawings (phase 4c) are counted in ai_usage like every other AI call.
-- Run once in the SQL Editor before deploying the function that uses them.
alter table public.ai_usage drop constraint if exists ai_usage_mode_check;
alter table public.ai_usage
  add constraint ai_usage_mode_check
  check (mode in (
    'read', 'read_files', 'translate', 'dish', 'themealdb',
    'enrich', 'recognize', 'optimize', 'variant', 'family', 'illustrate'
  ));

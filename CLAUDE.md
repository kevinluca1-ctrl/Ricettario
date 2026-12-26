# CLAUDE.md

## Project

Recipe archive + home kitchen ERP. Expo (React Native) + TypeScript + Supabase.
Full plan: docs/PLAN.md. Work only on the phase I name.

## Rules

- TypeScript strict, no `any`.
- No hardcoded UI strings. All text via i18next (de, en, it). Add keys to all three files.
- Never put API keys in the app. AI calls only via Supabase Edge Functions.
- AI results are drafts validated with Zod and confirmed by the user before saving.
- Scaling, units, nutrition, diet classification, inventory diff, costs: pure functions with unit tests. AI never produces final numbers.
- Variants (regional, dietary, personal) are new linked recipes; never modify the original.
- Recipe card stays simple; educational content (origin, history, dish family) goes one tap deeper.
- Local SQLite is the source of truth (offline-first).
- Every new version converts the data on the phone by itself and never costs a recipe, without the user needing a backup (docs/ENGINEERING.md, "Updates never cost a recipe").
- The app is for people who are not good with phones: every step explains itself, nothing typed is lost.
- Plan first, wait for approval, then implement. Small commits.
- Run lint + tests before saying a task is done.
- Do not use the em dash character in UI copy or docs.

## Engineering

- Current status and open items: docs/STATUS.md (read first, update at session end).
- Words and their meaning: CONTEXT.md. Decisions and why: docs/adr/ (a new questionable decision gets a record).
- Definition of done: docs/ENGINEERING.md, section Definition of done.
- How we build and the performance budgets: docs/ENGINEERING.md.
- Recurring tasks have project skills in .claude/skills: verify, db-change, ui-text, phone-check.
- Text fields use StableTextInput; never Paper TextInput directly.
- Every bug found on the phone gets a regression test before the fix is committed.

## Commands

- npm run dev / npm run android / npm run web
- npm test
- npm run lint
- npm run typecheck
- npm run bench (data-layer timings, 300 recipes)

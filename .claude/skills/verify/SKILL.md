---
name: verify
description: Run every Ricettario check (lint, types, formatting, tests, Android bundle) before saying work is done or committing. Use after any code, seed or translation change.
---

# Verify a change

Run from the repository root, in this order; stop at the first failure and fix it.

```bash
npm run lint            # includes the no-hardcoded-UI-strings rule
npm run typecheck
npm run format:check    # npx prettier --write <paths> to fix
npm test                # Jest: repositories, engines, screens
npx expo export --platform android --output-dir "$TMPDIR/ricettario-export"
```

The export catches what Jest cannot: Metro resolution, Babel plugins (`.sql` inline
imports, worklets) and native-only imports. Delete nothing; the output dir is temporary.

Optional when touching data access or lists:

```bash
npm run bench           # timings for a 300-recipe archive; compare with docs/ENGINEERING.md budgets
```

Report results plainly: which checks ran, what failed, what was fixed. Never say "done"
with a failing check, and never claim something works on the phone unless the user
confirmed it there.

// Copies the code the Edge Functions share with the app from src/ to
// supabase/functions/_shared (flat, with the .ts extensions Deno needs).
// `node scripts/sync-functions.mjs` writes; `--check` fails when the copies are stale.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const FILES = [
  'src/features/recipes/units.ts',
  'src/features/import/draft.ts',
  'src/features/import/ai/extract.ts',
  'src/features/import/ai/translate.ts',
  'src/features/import/ai/mealDbRequest.ts',
  'src/features/import/ai/dish.ts',
  'src/features/import/ai/quota.ts',
  'src/features/import/ai/structured.ts',
  'src/features/optimize/foodSafety.ts',
  'src/features/import/ai/enrich.ts',
  'src/features/import/ai/optimize.ts',
  'src/features/import/ai/variant.ts',
  'src/features/import/ai/family.ts',
  'src/features/import/ai/recognize.ts',
  'src/features/import/ai/providers.ts',
  'src/features/import/ai/illustrate.ts',
  'src/features/import/ai/ingredients.ts',
  'src/features/import/ai/receipt.ts',
  'src/features/import/ai/inventory.ts',
  'src/features/import/ai/ideas.ts',
  'src/features/import/ai/learn.ts',
  'src/features/import/ai/compose.ts',
  'src/features/import/ai/dictateStock.ts',
  'src/features/import/ai/dictateRecipe.ts',
  'src/features/import/ai/modes.ts',
  'src/features/import/ai/feedback.ts',
];
const target = join(root, 'supabase/functions/_shared');

export function shared() {
  return FILES.map((file) => {
    const source = readFileSync(join(root, file), 'utf8').replace(
      /from '(\.[^']*)'/g,
      (_match, path) => `from './${basename(path)}.ts'`,
    );
    return {
      name: basename(file),
      content: `// GENERATED from ${file} by scripts/sync-functions.mjs. Do not edit here.\n${source}`,
    };
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  let stale = false;
  if (!check) mkdirSync(target, { recursive: true });
  for (const { name, content } of shared()) {
    const path = join(target, name);
    if (check) {
      if (!existsSync(path) || readFileSync(path, 'utf8') !== content) {
        console.error(`stale: ${name}`);
        stale = true;
      }
    } else {
      writeFileSync(path, content);
    }
  }
  if (stale) process.exit(1);
}

/** @jest-environment node */
// Contents nobody plans for: very long, very many, odd characters, and backups that were cut or changed.
import JSZip from 'jszip';

import { buildRecipeExport } from '@/features/export/buildExport';
import { exportLabels, exportRecipeWords } from '@/features/export/labels';
import { chatLines, ingredientColumns } from '@/features/export/preview';
import { recipeToDocx } from '@/features/export/recipeDocx';
import { recipeToHtml } from '@/features/export/recipeHtml';
import { recipeToText } from '@/features/export/recipeText';
import { buildRecipeDoc, rankRecipes } from '@/features/search/recipeSearch';
import {
  BackupError,
  createBackupZip,
  openBackupZip,
  restoreSnapshot,
  snapshot,
} from '../backup/backup';
import { createRecipe, getRecipe, listRecipes, toRecipeInput } from '../repositories/recipes';
import { listRecipeTexts } from '../repositories/search';
import { moveToTrash, restoreFromTrash } from '../repositories/trash';
import { createVariant } from '../repositories/variants';
import { runSeed } from '../seed';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';

const ODD = `Nonna's "best" <b>sugo</b> & 100 % \\n {{x}} $& %s '; DROP TABLE recipes; -- 👩‍🍳🇮🇹 ﷽ مرحبا 日本 e\u0301`;
const LONG = 'Ein sehr langer Satz, der nicht aufhört und immer weiter erzählt. '.repeat(1500);
const WORD = 'Donaudampfschifffahrtsgesellschaftskapitänskajüte'.repeat(20);

function giant(db: AppDb): string {
  return createRecipe(db, {
    title: ODD,
    description: LONG,
    notes: `${ODD}\n${WORD}`,
    servingsBase: 0.5,
    ingredients: Array.from({ length: 400 }, (_, i) => ({
      rawText: i % 2 ? `${ODD} ${i}` : WORD,
      quantity: i % 3 ? 1e9 : 0.0001,
      unit: 'g',
      groupLabel: `Group ${i % 7} ${ODD}`,
    })),
    steps: Array.from({ length: 200 }, (_, i) => ({ text: i % 5 ? `${i} ${ODD}` : LONG })),
  });
}

async function newDb(): Promise<AppDb> {
  const db = await createTestDb();
  runSeed(db);
  return db;
}

describe('extreme recipes', () => {
  it('are saved, copied, binned, taken back and backed up unchanged', async () => {
    const db = await newDb();
    const id = giant(db);
    const before = getRecipe(db, id)!;
    expect(before.recipe.title).toContain('DROP TABLE recipes; --');
    expect(before.ingredients).toHaveLength(400);
    expect(before.steps).toHaveLength(200);

    const variant = createVariant(db, id, {
      title: ODD,
      variantType: 'personal',
      variantSummary: LONG,
    });
    expect(getRecipe(db, variant)?.ingredients).toHaveLength(400);

    const binned = moveToTrash(db, 'recipe', [id]);
    expect(getRecipe(db, id)).toBeNull();
    expect(restoreFromTrash(db, binned)).toEqual({ restored: 1, kept: 0 });
    expect(toRecipeInput(getRecipe(db, id)!)).toEqual(toRecipeInput(before));

    const opened = await openBackupZip(
      await createBackupZip(snapshot(db), new Map(), { appVersion: '1.0.0' }),
    );
    const other = await newDb();
    restoreSnapshot(other, opened.data);
    expect(toRecipeInput(getRecipe(other, id)!)).toEqual(toRecipeInput(before));
    expect(listRecipes(other)).toHaveLength(2);
  });

  it('are found, and odd searches find nothing instead of failing', async () => {
    const db = await newDb();
    const id = giant(db);
    const docs = listRecipeTexts(db).map(buildRecipeDoc);
    expect(rankRecipes(docs, 'nonna sugo')).toEqual([id]);
    for (const query of [
      ODD,
      LONG,
      WORD,
      '%',
      '_',
      "'",
      '"',
      '\\',
      '(',
      '[',
      '*',
      '👩‍🍳',
      ' ',
      '\n',
    ]) {
      expect(Array.isArray(rankRecipes(docs, query))).toBe(true);
      expect(Array.isArray(listRecipes(db, { search: query }))).toBe(true);
    }
  });

  it('go through every export without breaking the file', async () => {
    const db = await newDb();
    const detail = getRecipe(db, giant(db))!;
    const labels = exportLabels('de', detail.recipe);
    const recipe = buildRecipeExport(detail, {
      language: 'de',
      servings: 3,
      unitSystem: 'metric',
      ...exportRecipeWords('de'),
      macros: true,
      origin: true,
      alsoKnownAs: true,
      nutritionInputs: [],
      originName: ODD,
      alsoKnownAsNames: [ODD, WORD],
      diets: [],
    });
    const text = recipeToText(recipe, labels);
    expect(text).toContain('DROP TABLE');
    expect(chatLines(text).length).toBeGreaterThan(600);
    const rows = ingredientColumns(recipe.lines, 2).flat();
    expect(rows.filter((row) => row.kind === 'line')).toHaveLength(400);

    const html = recipeToHtml(recipe, labels);
    expect(html).not.toContain('<b>sugo</b>');
    expect(html).toContain('&lt;b&gt;sugo&lt;/b&gt;');

    const docx = await JSZip.loadAsync(await recipeToDocx(recipe, labels));
    const xml = await docx.file('word/document.xml')!.async('string');
    expect(xml).not.toContain('<b>sugo');
    // Characters XML does not allow would make Word refuse the file.
     
    expect(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/.test(xml)).toBe(false);
  });
});

describe('damaged backups', () => {
  let zip: Uint8Array;
  let db: AppDb;

  beforeAll(async () => {
    db = await newDb();
    createRecipe(db, {
      title: 'Stays',
      ingredients: [{ rawText: 'salt' }],
      steps: [{ text: 'Mix.' }],
    });
    zip = await createBackupZip(snapshot(db), new Map(), { appVersion: '1.0.0' });
  });

  const attempt = async (bytes: Uint8Array): Promise<'restored' | 'refused'> => {
    let opened;
    try {
      opened = await openBackupZip(bytes);
    } catch (error) {
      expect(error).toBeInstanceOf(BackupError);
      return 'refused';
    }
    try {
      restoreSnapshot(db, opened.data);
      return 'restored';
    } catch {
      return 'refused';
    }
  };

  it('that were cut off are refused, and nothing is lost', async () => {
    for (const share of [0, 0.01, 0.25, 0.5, 0.9, 0.99, 0.999]) {
      expect(await attempt(zip.slice(0, Math.floor(zip.length * share)))).toBe('refused');
      expect(listRecipes(db).map((recipe) => recipe.title)).toEqual(['Stays']);
    }
  });

  it('with changed bytes are refused or read, but never leave half an archive', async () => {
    for (let at = 0; at < zip.length; at += Math.ceil(zip.length / 60)) {
      const bytes = zip.slice();
      bytes[at] = (bytes[at] ?? 0) ^ 0xff;
      await attempt(bytes);
      expect(listRecipes(db)).toHaveLength(1);
      expect(getRecipe(db, listRecipes(db)[0]!.id)?.ingredients).toHaveLength(1);
    }
  });

  it('with wrong contents are refused, and nothing is lost', async () => {
    const good = snapshot(db);
    const recipe = good.tables.recipes![0]!;
    const cases: Record<string, unknown>[] = [
      { ...good.tables, recipes: [{ ...recipe, title: null }] },
      { ...good.tables, recipes: [{ id: 'x' }] },
      { ...good.tables, recipe_steps: [{ id: 's', recipeId: 'gone', orderIndex: 0, text: 'x' }] },
      { ...good.tables, recipes: 'none' },
      { ...good.tables, recipes: [{ ...recipe, tags: { not: 'a list' } }] },
    ];
    for (const tables of cases) {
      const bytes = await createBackupZip({ tables } as never, new Map(), { appVersion: '1.0.0' });
      expect(await attempt(bytes)).toBe('refused');
      expect(listRecipes(db).map((one) => one.title)).toEqual(['Stays']);
    }
  });
});

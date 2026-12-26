// Until 1.0.1 the import cut the end off words behind the comma: a rule for German adjectives
// also ran on English and Italian ("juice" became "juic", "tritate" became "tritat"). This gives
// saved recipes their letters back. Only words the rule is known to have cut are touched.
import { and, eq, isNotNull } from 'drizzle-orm';

import { recipeIngredients, recipes, recipeTranslations } from '../schema/tables';
import type { AppDb } from '../types';

const WORDS: Readonly<Record<string, string>> = {
  en: [
    'juice large whole coarse loose entire white orange purple little double simple single',
    'powder tender pepper temperature edible leaves halves pieces slices cloves leftover sauce',
    'middle table range flakes active caster superfine homemade squares wedges overripe',
  ].join(' '),
  it: [
    'grande fresche piccole intere mature dolce secche verde polvere extravergine grosse rosse',
    'gialle bianche cotte crude calde fredde tiepide bollente fondente naturale integrale magre',
    'ambiente fette fettine rondelle listarelle julienne scorze bucce sottile abbondante',
  ].join(' '),
};
/** Italian participles and adverbs: no Italian word ends like this without its "e". */
const ITALIAN_CUT = /^\p{Ll}{2,}(?:at|it|ut|ment)$/u;

/** What the old rule left of a word. */
function cut(word: string): string {
  const ending = ['er', 'es', 'em', 'e'].find(
    (end) => word.endsWith(end) && word.length - end.length >= 4,
  );
  return ending ? word.slice(0, -ending.length) : word;
}

const WHOLE = new Map(
  Object.entries(WORDS).map(([language, words]) => [
    language,
    new Map(words.split(' ').map((word) => [cut(word), word])),
  ]),
);

export function restoreCutWord(word: string, language: string): string {
  const known = WHOLE.get(language)?.get(word);
  if (known) return known;
  return language === 'it' && word.length >= 5 && ITALIAN_CUT.test(word) ? `${word}e` : word;
}

/** The words behind the comma were joined one by one with ", ". */
const restoreAll = (text: string, language: string) =>
  text
    .split(', ')
    .map((part) => restoreCutWord(part, language))
    .join(', ');

/** Repairs saved recipes; the words of a translation follow the original's. */
export function repairCutWords(db: AppDb): void {
  const rows = db
    .select({
      id: recipeIngredients.id,
      recipeId: recipeIngredients.recipeId,
      preparation: recipeIngredients.preparation,
      language: recipes.languageOriginal,
    })
    .from(recipeIngredients)
    .innerJoin(recipes, eq(recipes.id, recipeIngredients.recipeId))
    .where(isNotNull(recipeIngredients.preparation))
    .all();
  /** Recipe -> its preparations as they were -> as they are now. */
  const texts = new Map<string, Map<string, string>>();
  for (const { id, recipeId, preparation, language } of rows) {
    if (!preparation) continue;
    const whole = language ? restoreAll(preparation, language) : preparation;
    texts.set(recipeId, (texts.get(recipeId) ?? new Map()).set(preparation, whole));
    if (whole === preparation) continue;
    db.update(recipeIngredients)
      .set({ preparation: whole })
      .where(eq(recipeIngredients.id, id))
      .run();
  }
  for (const row of db.select().from(recipeTranslations).all()) {
    const own = texts.get(row.recipeId);
    if (!own) continue;
    const next = Object.fromEntries(
      Object.entries(row.texts).map(([source, text]) => {
        const whole = own.get(source);
        return whole === undefined ? [source, text] : [whole, restoreAll(text, row.language)];
      }),
    );
    if (JSON.stringify(next) === JSON.stringify(row.texts)) continue;
    db.update(recipeTranslations)
      .set({ texts: next })
      .where(
        and(
          eq(recipeTranslations.recipeId, row.recipeId),
          eq(recipeTranslations.language, row.language),
        ),
      )
      .run();
  }
}

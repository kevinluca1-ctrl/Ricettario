import { DIET_SEED } from '../seed/diets';
import { INGREDIENT_SEED } from '../seed/ingredients';
import { PLACE_SEED } from '../seed/places';
import { TERM_SEED } from '../seed/terms';
import { THEME_SEED } from '../seed/themes';

type Named = { id: string; names: Record<string, string | undefined> };

const ALL: { source: string; rows: readonly Named[] }[] = [
  { source: 'ingredients', rows: INGREDIENT_SEED },
  { source: 'terms', rows: TERM_SEED },
  { source: 'places', rows: PLACE_SEED },
  { source: 'themes', rows: THEME_SEED },
  { source: 'diets', rows: DIET_SEED },
];

/** First letter, skipping a leading apostrophe ("'Nduja") or digits. */
function firstLetter(label: string): string | undefined {
  return [...label].find((char) => /\p{L}/u.test(char));
}

describe('label capitalisation', () => {
  it('starts every label with a capital letter in every language', () => {
    const wrong: string[] = [];
    for (const { source, rows } of ALL) {
      for (const row of rows) {
        for (const [lang, label] of Object.entries(row.names)) {
          if (!label) continue;
          const letter = firstLetter(label);
          if (letter && letter !== letter.toUpperCase())
            wrong.push(`${source} ${row.id} ${lang}: ${label}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });
});

/** @jest-environment node */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { INGREDIENT_SEED } from '../seed/ingredients';
import { NUTRITION_SEED } from '../seed/nutrition';

const byId = new Map(INGREDIENT_SEED.map((row) => [row.id, row]));
const get = (id: string) => {
  const row = byId.get(id);
  if (!row) throw new Error(`unknown ingredient ${id}`);
  return row;
};

describe('cheese varieties', () => {
  it('include aged sub-variants next to the base cheese', () => {
    for (const id of [
      'parmigiano_24',
      'parmigiano_36',
      'grana_padano_riserva',
      'pecorino_sardo_maturo',
      'gouda_old',
      'cheddar_extra_mature',
      'manchego_viejo',
      'comte_24',
      'mimolette_aged',
    ]) {
      expect(get(id).category).toBe('dairy');
    }
  });

  it('treat long-aged hard cheeses as practically lactose-free', () => {
    for (const id of [
      'parmigiano_36',
      'gouda_old',
      'manchego_curado',
      'comte',
      'gruyere',
      'kashkaval',
    ]) {
      expect(get(id).dietFlags).toEqual(expect.arrayContaining(['animal_origin', 'dairy']));
      expect(get(id).dietFlags).not.toContain('lactose');
      expect(get(id).allergens).toContain('milk');
    }
  });

  it('keep lactose in fresh and soft cheeses, including young variants', () => {
    for (const id of [
      'brie',
      'stracciatella',
      'pecorino_sardo_dolce',
      'halloumi',
      'cottage_cheese',
    ]) {
      expect(get(id).dietFlags).toContain('lactose');
    }
  });

  it('give grating cheeses a density for spoon and cup amounts', () => {
    expect(get('parmigiano_24').densityGPerMl).toBe(0.4);
    expect(get('grated_cheese').densityGPerMl).toBe(0.4);
  });

  it('have a nutrition mapping row for every ingredient', () => {
    const csv = readFileSync(path.join(__dirname, '../seed/nutrition/mapping.csv'), 'utf8');
    const mapped = new Set(
      csv
        .trim()
        .split('\n')
        .slice(1)
        .map((line) => line.split(',')[0]),
    );
    expect(INGREDIENT_SEED.map((row) => row.id).filter((id) => !mapped.has(id))).toEqual([]);
  });

  it('borrow values only from a cheese, never invent them', () => {
    const nutrition = new Map(NUTRITION_SEED.map((row) => [row.ingredientId, row]));
    expect(nutrition.get('parmigiano_36')?.source).toBe(nutrition.get('parmigiano')?.source);
    expect(nutrition.get('brie')?.source).toBe(nutrition.get('taleggio')?.source);
    expect(nutrition.has('harzer')).toBe(false);
  });
});

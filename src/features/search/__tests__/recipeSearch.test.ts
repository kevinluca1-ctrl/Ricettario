/** @jest-environment node */
import { buildRecipeDoc, rankRecipes, type RecipeText } from '../recipeSearch';
import { wordMatch } from '../text';

const recipe = (id: string, extra: Partial<RecipeText>): RecipeText => ({
  id,
  titles: [id],
  ingredients: [],
  labels: [],
  notes: '',
  steps: '',
  ...extra,
});

const docs = [
  recipe('carbonara', {
    titles: ['Spaghetti Carbonara'],
    ingredients: ['200 g Spaghetti', '150 g Guanciale', '3 Eier', 'eggs'],
    labels: ['Italian', 'Italienisch', 'Cucina italiana', 'Main course'],
    steps: 'Fry the guanciale until crisp and mix with the eggs.',
  }),
  recipe('kasespatzle', {
    titles: ['Käsespätzle'],
    ingredients: ['400 g Mehl', '200 g Bergkäse', 'Zwiebeln'],
    labels: ['German', 'Deutsch'],
  }),
  recipe('frischkase', {
    titles: ['Bagel mit Frischkäse'],
    ingredients: ['1 Bagel', '100 g Frischkäse'],
  }),
  recipe('tiramisu', {
    titles: ['Tiramisu'],
    ingredients: ['Mascarpone', 'Löffelbiskuits', 'Espresso'],
    notes: 'Best a day ahead.',
  }),
];
const search = (query: string) => rankRecipes(docs.map(buildRecipeDoc), query);

describe('word matching', () => {
  it('scores exact above start of a word above a typo', () => {
    expect(wordMatch('pasta', 'pasta')).toBe(1);
    expect(wordMatch('past', 'pasta')).toBeGreaterThan(wordMatch('pasto', 'pasta'));
    expect(wordMatch('xyz', 'pasta')).toBe(0);
  });

  it('knows plurals, compound words and a typo', () => {
    expect(wordMatch('eggs', 'egg')).toBeGreaterThan(0.8);
    expect(wordMatch('kase', 'frischkase')).toBeGreaterThan(0.6);
    expect(wordMatch('carbonra', 'carbonara')).toBeGreaterThan(0.5);
    expect(wordMatch('a', 'pasta')).toBe(0);
  });
});

describe('recipe search', () => {
  it('finds without accents, umlauts typed as ae, and with typos', () => {
    expect(search('kasespatzle')[0]).toBe('kasespatzle');
    expect(search('Kaesespaetzle')[0]).toBe('kasespatzle');
    expect(search('carbonra')[0]).toBe('carbonara');
    expect(search('tiramsu')[0]).toBe('tiramisu');
  });

  it('finds by ingredient in any language and by what is in the method', () => {
    expect(search('eier')).toContain('carbonara');
    expect(search('guanciale')[0]).toBe('carbonara');
    expect(search('crisp')).toEqual(['carbonara']);
    expect(search('ahead')).toEqual(['tiramisu']);
  });

  it('finds by cuisine and course labels', () => {
    expect(search('italienisch')).toEqual(['carbonara']);
    expect(search('main course')).toEqual(['carbonara']);
  });

  it('needs every typed word, and ranks a title above an ingredient', () => {
    expect(search('spaghetti käse')).toEqual([]);
    expect(search('kase')).toEqual(['kasespatzle', 'frischkase']);
    expect(search('mascarpone')).toEqual(['tiramisu']);
  });

  it('ends with the title first when the word is in the title and an ingredient', () => {
    const more = [
      recipe('a', { titles: ['Soup'], ingredients: ['Tomato'] }),
      recipe('b', { titles: ['Tomato soup'], ingredients: ['Tomato'] }),
    ];
    expect(rankRecipes(more.map(buildRecipeDoc), 'tomato')).toEqual(['b', 'a']);
  });

  it('returns everything for an empty search and nothing for no match', () => {
    expect(search('')).toHaveLength(4);
    expect(search('   ')).toHaveLength(4);
    expect(search('zzzzqq')).toEqual([]);
  });
});

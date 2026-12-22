/** @jest-environment node */
import { intentKey, understandQuery, type Vocabulary } from '../understandQuery';

const vocabulary: Vocabulary = {
  cuisines: [
    { id: 'cuisine.italian', label: 'Italian', names: ['Italienisch', 'Italian', 'Italiana'] },
    { id: 'cuisine.german', label: 'German', names: ['Deutsch', 'German', 'Tedesca'] },
  ],
  courses: [
    { id: 'course.dessert', label: 'Dessert', names: ['Dessert', 'Dolce al cucchiaio'] },
    {
      id: 'course.main_course',
      label: 'Main course',
      names: ['Hauptgericht', 'Main course', 'Secondo'],
    },
  ],
  diets: [
    { id: 'diet.vegan', label: 'Vegan', names: ['Vegan', 'Vegano'] },
    {
      id: 'diet.vegetarian',
      label: 'Vegetarian',
      names: ['Vegetarisch', 'Vegetarian', 'Vegetariano'],
    },
  ],
};
const kinds = (query: string, dismissed: string[] = []) => {
  const result = understandQuery(query, vocabulary, new Set(dismissed));
  return { rest: result.rest, keys: result.intents.map(intentKey) };
};

describe('understanding a search text', () => {
  it('reads a diet, a cuisine and a course, and leaves the other words', () => {
    expect(kinds('vegan italian pasta')).toEqual({
      rest: 'pasta',
      keys: ['diet:diet.vegan', 'cuisine:cuisine.italian'],
    });
    expect(kinds('Dessert Tiramisu').keys).toEqual(['course:course.dessert']);
    expect(kinds('main course chicken')).toEqual({
      rest: 'chicken',
      keys: ['course:course.main_course'],
    });
  });

  it('reads the same in German and Italian, also with an ending', () => {
    expect(kinds('vegetarisch deutsche suppe').keys).toEqual([
      'diet:diet.vegetarian',
      'cuisine:cuisine.german',
    ]);
    expect(kinds('vegano italiana').keys).toEqual(['diet:diet.vegan', 'cuisine:cuisine.italian']);
  });

  it('reads time limits in three languages', () => {
    const time = (query: string) =>
      understandQuery(query, vocabulary).intents.find((intent) => intent.kind === 'time');
    expect(time('pasta under 30 min')).toEqual({ kind: 'time', maxMinutes: 30 });
    expect(time('suppe unter 45 Minuten')).toEqual({ kind: 'time', maxMinutes: 45 });
    expect(time('dolce entro 20 minuti')).toEqual({ kind: 'time', maxMinutes: 20 });
    expect(time('< 25')).toEqual({ kind: 'time', maxMinutes: 25 });
    expect(time('bis 1 Stunde')).toEqual({ kind: 'time', maxMinutes: 60 });
    expect(time('schnell')).toEqual({ kind: 'time', maxMinutes: 30 });
    expect(time('veloce')).toEqual({ kind: 'time', maxMinutes: 30 });
  });

  it('does not read a number that is no time', () => {
    expect(kinds('5 spice chicken')).toEqual({ rest: '5 spice chicken', keys: [] });
    expect(kinds('top in 5 steps').keys).toEqual([]);
    expect(kinds('100 g mehl').keys).toEqual([]);
    expect(kinds('30 minute meals').keys).toEqual(['time']);
  });

  it('takes the time words out of the text', () => {
    expect(kinds('pasta under 30 min').rest).toBe('pasta');
    expect(kinds('quick pasta').rest).toBe('pasta');
  });

  it('reads favourites and recipes with a photo', () => {
    expect(kinds('favorites pasta')).toEqual({ rest: 'pasta', keys: ['favorite'] });
    expect(kinds('Lieblingsrezepte').keys).toEqual(['favorite']);
    expect(kinds('preferiti con foto')).toEqual({ rest: '', keys: ['favorite', 'photo'] });
    expect(kinds('mit foto kuchen')).toEqual({ rest: 'kuchen', keys: ['photo'] });
  });

  it('never takes an ingredient, and gives a removed chip back as text', () => {
    expect(kinds('tomate mozzarella').keys).toEqual([]);
    expect(kinds('vegan pasta', ['diet:diet.vegan'])).toEqual({ rest: 'vegan pasta', keys: [] });
    expect(kinds('under 30 min pasta', ['time'])).toEqual({
      rest: 'under 30 min pasta',
      keys: [],
    });
  });

  it('does nothing for an empty text', () => {
    expect(kinds('')).toEqual({ rest: '', keys: [] });
  });
});

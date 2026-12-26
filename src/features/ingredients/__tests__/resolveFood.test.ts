/** @jest-environment node */
import { listIngredients } from '@/db/repositories/ingredients';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';

import { guessPlace } from '../guessPlace';
import { createFoodResolver, type FoodResolver } from '../resolveFood';

describe('resolveFood', () => {
  let resolve: FoodResolver;
  beforeAll(async () => {
    const db = await createTestDb();
    runSeed(db);
    resolve = createFoodResolver(
      listIngredients(db),
      new Map([
        ['rewe bio hofkase', 'cheddar'],
        ['old food', 'gone'],
      ]),
    );
  });

  it.each([
    ['Eggs', 'egg'],
    ['Eier', 'egg'],
    ['Uova', 'egg'],
    ['Tomatoes', 'tomato'],
    ['Kartoffeln', 'potato'],
    ['Cherry tomatoes', 'cherry_tomato'],
    ['Rispentomaten', 'tomato'],
    ['Bio Zwiebeln', 'onion'],
    ['Red onions', 'red_onion'],
    ['Spätzle', 'spaetzle'],
    ['Spaetzle', 'spaetzle'],
    ['Ham', 'ham'],
    ['Cooked ham', 'cooked_ham'],
    ['Curd cheese', 'quark'],
    ['Pasta', 'pasta'],
    ['Hackfleisch', 'minced_meat'],
    ['Salatgurke', 'cucumber'],
    ['Irish cheddar', 'cheddar'],
    ['Vollmilch', 'milk'],
    // Foods of their own, not the one half of the name says.
    ['Peanut butter', 'peanut_butter'],
    ['Erdnussbutter', 'peanut_butter'],
    ['Kokosmilch', 'coconut_milk'],
    ['Latte di cocco', 'coconut_milk'],
    ['Reismehl', 'rice_flour'],
    ['Ghee', 'clarified_butter'],
  ])('%s is %s', (name, id) => expect(resolve(name)).toBe(id));

  it.each([
    'Coca-Cola Zero Sugar',
    'Pistachio butter',
    'Macadamiabutter',
    'Reismilch',
    'Butterkuchen',
    'Zzyzx',
    '',
  ])('%s is not taken for another food', (name) => expect(resolve(name)).toBeNull());

  it('knows what the user taught, and ignores a food that is gone', () => {
    expect(resolve('REWE Bio Hofkäse')).toBe('cheddar');
    expect(resolve('Old food')).toBeNull();
  });
});

it('guesses the place of things the library does not know', () => {
  expect(guessPlace('Hinterkochschinken Scheiben')).toBe('fridge');
  expect(guessPlace('Bergkäse gerieben')).toBe('fridge');
  expect(guessPlace('TK Himbeeren')).toBe('freezer');
  expect(guessPlace('Tomaten Dose')).toBe('pantry');
  expect(guessPlace('Coca-Cola')).toBeNull();
});

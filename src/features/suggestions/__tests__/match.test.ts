import { DISH_SEED } from '@/db/seed/dishes';

import { editDistance, matchDishes, normalizeName, scoreName, type Candidate } from '../match';

const dictionary: Candidate[] = DISH_SEED.map((dish) => ({
  id: dish.id,
  source: 'dictionary',
  label: dish.names.en,
  names: [
    dish.names.de,
    dish.names.en,
    dish.names.it,
    ...(dish.names.local ? [dish.names.local] : []),
    ...dish.aliases,
  ],
}));

const first = (query: string, candidates = dictionary) => matchDishes(query, candidates)[0]?.id;

describe('normalizeName', () => {
  it('folds case, accents, umlauts and punctuation', () => {
    expect(normalizeName('Crème brûlée')).toBe('creme brulee');
    expect(normalizeName('  CREME   Brulee! ')).toBe('creme brulee');
    expect(normalizeName('Käsespätzle')).toBe(normalizeName('Kaesespaetzle'));
    expect(normalizeName('Weißwurst')).toBe('weisswurst');
    expect(normalizeName('Pasta all’amatriciana')).toBe('pasta all amatriciana');
  });
});

describe('editDistance', () => {
  it('counts edits and swapped letters', () => {
    expect(editDistance('brulee', 'brulee', 2)).toBe(0);
    expect(editDistance('brule', 'brulee', 2)).toBe(1);
    expect(editDistance('carbonaar', 'carbonara', 2)).toBe(1);
    expect(editDistance('abc', 'xyz', 1)).toBe(2);
  });
});

describe('scoreName', () => {
  it('ranks exact over prefix over word prefix over contains over typos', () => {
    const scores = [
      scoreName('carbonara', 'carbonara'),
      scoreName('carbo', 'carbonara'),
      scoreName('carbo', 'spaghetti carbonara'),
      scoreName('bonara', 'spaghetti carbonara'),
      scoreName('carbonaar', 'carbonara'),
    ];
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
    expect(scores.every((score) => score > 0)).toBe(true);
  });

  it('allows no typos in short words', () => {
    expect(scoreName('pho', 'pha')).toBe(0);
  });
});

describe('matchDishes on the seeded dictionary', () => {
  it.each(['creme brulee', 'crème brûlée', 'Creme Brulee', 'creme brule', 'creme bru'])(
    'offers Crème brûlée for "%s"',
    (query) => {
      expect(first(query)).toBe('creme_brulee');
    },
  );

  it('finds dishes by German, Italian, local names and aliases', () => {
    expect(first('Kaesespaetzle')).toBe('kaesespaetzle');
    expect(first('Kässpatzen')).toBe('kaesespaetzle');
    expect(first('sebadas')).toBe('seadas');
    expect(first('Culurgionis')).toBe('culurgiones');
    expect(first('Suppa cuata')).toBe('suppa_cuata');
    expect(first('Grie Soß')).toBe('gruene_sosse');
    expect(first('Zwiebelsuppe')).toBe('soupe_oignon');
  });

  it('needs two letters', () => {
    expect(matchDishes('c', dictionary)).toEqual([]);
  });

  it('puts the own archive first when the fit is equal', () => {
    const own: Candidate = {
      id: 'r1',
      source: 'archive',
      label: 'Carbonara della nonna',
      names: ['Carbonara della nonna'],
    };
    const results = matchDishes('carbonara', [...dictionary, own]);
    expect(results[0]?.id).toBe('carbonara');
    expect(matchDishes('carbon', [...dictionary, own])[0]?.id).toBe('r1');
  });

  it('limits the list', () => {
    expect(matchDishes('pa', dictionary, 3)).toHaveLength(3);
  });
});

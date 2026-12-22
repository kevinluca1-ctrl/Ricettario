import { createRecipe, getRecipe } from '../repositories/recipes';
import {
  alsoKnownAs,
  getRecipeFamily,
  listFamilies,
  saveRecipeFamily,
  type FamilyInput,
} from '../repositories/families';
import { runSeed } from '../seed';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';

let db: AppDb;
beforeEach(async () => {
  db = await createTestDb();
  runSeed(db);
});

const input = (extra: Partial<FamilyInput> = {}): FamilyInput => ({
  familyId: null,
  label: 'Filled pastries',
  description: 'Layered dough pastries.',
  language: 'en',
  originStatus: 'disputed',
  originNote: 'Claimed by several places.',
  members: [
    { localName: 'Börek', language: 'tr', placeId: null, keyDifferences: ['Thin yufka'] },
    { localName: 'Burek', language: 'bs', placeId: null, keyDifferences: [] },
  ],
  claims: [],
  ...extra,
});

describe('dish families', () => {
  it('links a recipe to a new family with its local names', () => {
    const id = createRecipe(db, { title: 'Börek' });
    saveRecipeFamily(db, id, input());
    const family = getRecipeFamily(db, id);
    expect(family?.canonicalLabel).toBe('Filled pastries');
    expect(family?.originStatus).toBe('disputed');
    expect(family?.members).toHaveLength(2);
    expect(family?.members.find((m) => m.localName === 'Börek')?.recipeId).toBe(id);
    expect(getRecipe(db, id)?.recipe.title).toBe('Börek');
  });

  it('links börek and burek into one family, reusing it by name', () => {
    const borek = createRecipe(db, { title: 'Börek' });
    const burek = createRecipe(db, { title: 'Burek' });
    saveRecipeFamily(db, borek, input());
    saveRecipeFamily(
      db,
      burek,
      input({
        label: 'filled  Pastries',
        members: [
          { localName: 'Burek', language: 'bs', placeId: null, keyDifferences: [] },
          { localName: 'Byrek', language: 'sq', placeId: null, keyDifferences: [] },
        ],
      }),
    );
    expect(listFamilies(db)).toHaveLength(1);
    const family = getRecipeFamily(db, burek);
    expect(family?.members.map((m) => m.localName).sort()).toEqual(['Burek', 'Byrek', 'Börek']);
    expect(getRecipeFamily(db, borek)?.id).toBe(family?.id);
    expect(alsoKnownAs(family!, { title: 'Burek', dishLocalName: null }).sort()).toEqual([
      'Byrek',
      'Börek',
    ]);
  });

  it('joins a chosen family and escalates the origin to disputed, never the other way', () => {
    const a = createRecipe(db, { title: 'Börek' });
    const b = createRecipe(db, { title: 'Burek' });
    const familyId = saveRecipeFamily(db, a, input({ originStatus: 'unknown', originNote: '' }));
    saveRecipeFamily(db, b, input({ familyId, label: 'Other', originStatus: 'disputed' }));
    expect(getRecipeFamily(db, b)?.originStatus).toBe('disputed');
    saveRecipeFamily(db, a, input({ familyId, originStatus: 'agreed' }));
    expect(getRecipeFamily(db, a)?.originStatus).toBe('disputed');
  });
});

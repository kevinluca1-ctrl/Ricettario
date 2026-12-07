/** @jest-environment node */
import { fromFormValues, toFormValues } from '@/features/recipes/form';

import { createBackupZip, openBackupZip, restoreSnapshot, snapshot } from '../backup/backup';
import { createRecipe, getRecipe, toRecipeInput } from '../repositories/recipes';
import { createVariant } from '../repositories/variants';
import { runSeed } from '../seed';
import { createTestDb } from '../testing/testDb';

describe('recipe Wikidata id', () => {
  it('is saved, read back, copied into variants and backed up', async () => {
    const db = await createTestDb();
    runSeed(db);
    const id = createRecipe(db, { title: 'Culurgiones', wikidataId: 'Q3699362' });
    const detail = getRecipe(db, id);
    expect(detail?.recipe.wikidataId).toBe('Q3699362');
    expect(detail && toRecipeInput(detail).wikidataId).toBe('Q3699362');

    const variant = createVariant(db, id, {
      variantType: 'personal',
      title: 'Mine',
      variantSummary: 'mine',
    });
    expect(getRecipe(db, variant)?.recipe.wikidataId).toBe('Q3699362');

    const fresh = await createTestDb();
    runSeed(fresh);
    const zip = await createBackupZip(snapshot(db), new Map(), { appVersion: '1' });
    restoreSnapshot(fresh, (await openBackupZip(zip)).data);
    expect(getRecipe(fresh, id)?.recipe.wikidataId).toBe('Q3699362');
  });

  it('travels through the form and empty means none', async () => {
    const values = toFormValues(null, 'en');
    expect(values.wikidataId).toBe('');
    const empty = fromFormValues({ ...values, title: 'Pane' });
    expect(empty.ok && empty.input.wikidataId).toBeNull();
    const picked = fromFormValues({ ...values, title: 'Pavlova', wikidataId: 'Q1419824' });
    expect(picked.ok && picked.input.wikidataId).toBe('Q1419824');
  });

  it('rejects anything that is not an item id', async () => {
    const db = await createTestDb();
    expect(() => createRecipe(db, { title: 'x', wikidataId: 'P31' })).toThrow();
  });
});

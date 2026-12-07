/** @jest-environment node */
import { snapshot } from '../backup/backup';
import { LOOKUP_MAX_AGE_MS, readLookup, writeLookup } from '../repositories/onlineLookups';
import { createTestDb } from '../testing/testDb';

describe('online lookup cache', () => {
  it('returns a saved answer until it is too old, and replaces it', async () => {
    const db = await createTestDb();
    expect(readLookup(db, 'wikidata:it:culurgiones', 0)).toBeNull();

    writeLookup(db, 'wikidata:it:culurgiones', '[1]', 1000);
    expect(readLookup(db, 'wikidata:it:culurgiones', 2000)).toBe('[1]');
    expect(readLookup(db, 'wikidata:it:culurgiones', 1000 + LOOKUP_MAX_AGE_MS + 1)).toBeNull();

    writeLookup(db, 'wikidata:it:culurgiones', '[2]', 5000);
    expect(readLookup(db, 'wikidata:it:culurgiones', 6000)).toBe('[2]');
  });

  it('is not part of a backup', async () => {
    const db = await createTestDb();
    writeLookup(db, 'wikidata:en:pavlova', '[]', 1);
    expect(Object.keys(snapshot(db).tables)).not.toContain('online_lookups');
  });
});

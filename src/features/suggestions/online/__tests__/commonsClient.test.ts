/** @jest-environment node */
import { createTestDb } from '@/db/testing/testDb';

import { parseImageInfo } from '../commons';
import { findCommonsPhoto, saveCommonsPhoto, savedCommonsPhoto } from '../commonsClient';
import claims from './fixtures/claims-culurgiones.json';
import culurgione from './fixtures/commons-culurgione.json';

jest.mock('expo-constants', () => ({ expoConfig: { version: '1.0.0' } }));
jest.mock('expo-image-manipulator', () => ({}));

describe('Commons lookup', () => {
  it('asks Wikidata for the image, then Commons for its license', async () => {
    const urls: string[] = [];
    const photo = await findCommonsPhoto('Q3699362', {
      fetch: async (url) => {
        urls.push(url);
        return url.startsWith('https://www.wikidata.org/') ? claims : culurgione;
      },
    });
    expect(urls.map((url) => new URL(url).host)).toEqual([
      'www.wikidata.org',
      'commons.wikimedia.org',
    ]);
    expect(photo?.attribution.license).toBe('CC BY-SA 2.0');
  });

  it('stops after the first request when the item has no image', async () => {
    const fetch = jest.fn(async () => ({ claims: {} }));
    await expect(findCommonsPhoto('Q1', { fetch })).resolves.toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('saves a photo and also "no photo", so neither is asked again', async () => {
    const db = await createTestDb();
    expect(savedCommonsPhoto(db, 'Q3699362')).toBeUndefined();
    const photo = parseImageInfo(culurgione);
    saveCommonsPhoto(db, 'Q3699362', photo);
    expect(savedCommonsPhoto(db, 'Q3699362')).toEqual(photo);
    saveCommonsPhoto(db, 'Q1', null);
    expect(savedCommonsPhoto(db, 'Q1')).toBeNull();
  });
});

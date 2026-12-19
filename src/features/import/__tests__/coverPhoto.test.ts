/** @jest-environment node */
import { parseDraft, type DraftRecipeInput } from '../draft';
import { coverCandidate } from '../coverPhoto';

function draftOf(input: Partial<DraftRecipeInput>) {
  const result = parseDraft({
    title: { value: 'Test' },
    language: 'de',
    steps: [{ text: 'Kochen.' }],
    source: { kind: 'url', url: 'https://eatsmarter.de/rezepte/x', name: 'EAT SMARTER' },
    ...input,
  });
  if (!result.ok) throw new Error(result.error);
  return result.draft;
}

describe('cover photo offered by a website import', () => {
  it('offers the page photo with the site as credit', () => {
    const cover = coverCandidate(draftOf({ imageUrl: 'https://cdn.example.com/carbonara.jpg' }));
    expect(cover).toEqual({
      url: 'https://cdn.example.com/carbonara.jpg',
      attribution: {
        source: 'import',
        license: null,
        licenseUrl: null,
        author: 'EAT SMARTER',
        sourceUrl: 'https://eatsmarter.de/rezepte/x',
      },
    });
  });

  it('prefers the named author and offers nothing without a photo or for pasted text', () => {
    const named = draftOf({
      imageUrl: 'https://cdn.example.com/a.jpg',
      source: { kind: 'url', url: 'https://x.example/r', name: 'Site', author: 'Anna' },
    });
    expect(coverCandidate(named)?.attribution.author).toBe('Anna');
    expect(coverCandidate(draftOf({}))).toBeNull();
    expect(
      coverCandidate(
        draftOf({ imageUrl: 'https://cdn.example.com/a.jpg', source: { kind: 'text' } }),
      ),
    ).toBeNull();
  });

  it('also offers the photo of a TheMealDB meal, credited to TheMealDB', () => {
    const cover = coverCandidate(
      draftOf({
        imageUrl: 'https://www.themealdb.com/images/a.jpg',
        source: { kind: 'themealdb', url: 'https://www.themealdb.com/meal/1', name: 'TheMealDB' },
      }),
    );
    expect(cover?.attribution).toMatchObject({ source: 'import', author: 'TheMealDB' });
  });
});

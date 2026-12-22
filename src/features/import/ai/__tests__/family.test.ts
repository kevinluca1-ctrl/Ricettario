/** @jest-environment node */
import {
  familyRequestSchema,
  familySuggestionSchema,
  suggestFamily,
  familySystemPrompt,
} from '../family';
import { handleMode } from '../modes';

const request = familyRequestSchema.parse({
  title: 'Börek',
  cuisine: 'Turkish',
  knownFamilies: ['Filled pastries'],
});
const good = {
  familyLabel: 'Filled pastries',
  description: 'Layered dough pastries.',
  members: [
    {
      localName: 'Börek',
      language: 'tr',
      placeName: 'Istanbul',
      countryCode: 'TR',
      keyDifferences: ['Thin yufka sheets'],
    },
    {
      localName: 'Burek',
      language: 'bs',
      placeName: 'Sarajevo',
      countryCode: 'BA',
      keyDifferences: ['Often meat-filled'],
    },
  ],
  originStatus: 'disputed',
  originNote: 'Claimed by several places.',
  claims: [{ placeName: 'Istanbul', countryCode: 'TR', note: 'Ottoman kitchens.' }],
  confidence: 'medium',
};

describe('dish family suggestion', () => {
  it('asks to reuse known families and never to take a side', () => {
    const prompt = familySystemPrompt(request);
    expect(prompt).toContain('Filled pastries');
    expect(prompt).toContain('never take a side');
  });

  it('returns the checked family', async () => {
    const result = await suggestFamily(request, async () => JSON.stringify(good));
    expect(result.ok && result.family.originStatus).toBe('disputed');
    expect(result.ok && result.family.members).toHaveLength(2);
  });

  it('limits key differences to three and needs an origin status', () => {
    expect(
      familySuggestionSchema.safeParse({
        ...good,
        members: [{ ...good.members[0], keyDifferences: ['a', 'b', 'c', 'd'] }],
      }).success,
    ).toBe(false);
    expect(familySuggestionSchema.safeParse({ ...good, originStatus: 'maybe' }).success).toBe(
      false,
    );
  });

  it('knows a refusal and gives up after a bad retry', async () => {
    expect(await suggestFamily(request, async () => '{"notADish": true}')).toEqual({
      ok: false,
      reason: 'not_a_dish',
    });
    expect(await suggestFamily(request, async () => 'x')).toEqual({ ok: false, reason: 'invalid' });
  });

  it('is served by the mode handler with a 422 for a non-dish', async () => {
    expect(
      (await handleMode({ mode: 'family', ...request }, async () => JSON.stringify(good)))?.status,
    ).toBe(200);
    expect(
      await handleMode({ mode: 'family', ...request }, async () => '{"notADish":true}'),
    ).toMatchObject({ status: 422, body: { error: 'not_a_dish' } });
  });
});

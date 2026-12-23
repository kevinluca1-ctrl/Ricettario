/** @jest-environment node */
import { allTitles, needsTitle, recipeTitles, type TitleSource } from '../titles';

const source = (extra: Partial<TitleSource>): TitleSource => ({
  title: 'Omas Suppe',
  dishLocalName: null,
  languageOriginal: 'de',
  titleNames: {},
  ...extra,
});

describe('the two names of a recipe', () => {
  it('puts the name the setting prefers first and keeps the other', () => {
    const recipe = source({ titleNames: { en: "Grandma's soup" } });
    expect(recipeTitles(recipe, null, { language: 'en', first: 'translated' })).toEqual({
      title: "Grandma's soup",
      otherTitle: 'Omas Suppe',
    });
    expect(recipeTitles(recipe, null, { language: 'en', first: 'local' })).toEqual({
      title: 'Omas Suppe',
      otherTitle: "Grandma's soup",
    });
  });

  it('has one name when both are the same word', () => {
    expect(recipeTitles(source({}), null, { language: 'de', first: 'translated' })).toEqual({
      title: 'Omas Suppe',
      otherTitle: null,
    });
    const accent = source({ title: 'Gulyás', dishLocalName: 'gulyas' });
    expect(recipeTitles(accent, null, { language: 'de', first: 'local' }).otherTitle).toBeNull();
  });

  it('prefers a title the user saved to one the AI or the list gave', () => {
    const recipe = source({ titleNames: { en: 'Soup of grandma' } });
    expect(recipeTitles(recipe, "Nan's soup", { language: 'en', first: 'translated' }).title).toBe(
      "Nan's soup",
    );
  });

  it('knows the names of a dish of the list without the AI', () => {
    const recipe = source({ title: 'Butter chicken', languageOriginal: 'en' });
    const titles = recipeTitles(recipe, null, { language: 'de', first: 'local' });
    expect(titles.title).toBe('Murgh makhani');
    expect(titles.otherTitle).not.toBeNull();
    expect(needsTitle(recipe, null, 'de')).toBe(false);
  });

  it('never swaps the short name the user chose for the long one of the list', () => {
    for (const title of ['Carbonara', 'Stollen']) {
      for (const languageOriginal of [null, 'de', 'en']) {
        for (const first of ['translated', 'local'] as const) {
          const recipe = source({ title, languageOriginal });
          expect(recipeTitles(recipe, null, { language: 'de', first }).title).toBe(title);
        }
      }
    }
  });

  it('asks for a title only where there is none', () => {
    expect(needsTitle(source({}), null, 'de')).toBe(false);
    expect(needsTitle(source({}), null, 'en')).toBe(true);
    expect(needsTitle(source({}), "Nan's soup", 'en')).toBe(false);
    expect(needsTitle(source({ titleNames: { en: 'x' } }), null, 'en')).toBe(false);
  });

  it('gives every name to the search', () => {
    expect(
      allTitles(source({ dishLocalName: 'Supp', titleNames: { it: 'Zuppa' } }), ['Soup']),
    ).toEqual(['Omas Suppe', 'Soup', 'Supp', 'Zuppa']);
  });
});

/** @jest-environment node */
import de from '@/i18n/locales/de/guide.json';
import en from '@/i18n/locales/en/guide.json';
import it_ from '@/i18n/locales/it/guide.json';
import helpDe from '@/i18n/locales/de/help.json';
import helpEn from '@/i18n/locales/en/help.json';
import helpIt from '@/i18n/locales/it/help.json';
import { HELP_TOPICS } from '@/features/help/topics';

import { CHAPTER_IDS, CHAPTERS, currentStep, nextChapter, type GuideFacts } from '../chapters';

const none = { recipes: 0, stock: 0, shopping: 0, ticked: 0 };
const facts = (extra: Partial<GuideFacts> = {}): GuideFacts => ({
  path: '/',
  ...none,
  base: none,
  form: null,
  shoppingOpen: false,
  cookStep: 0,
  cookEnd: false,
  exported: false,
  automatic: false,
  ...extra,
});
const keyAt = (chapter: keyof typeof CHAPTERS, now: GuideFacts) =>
  CHAPTERS[chapter].steps[currentStep(chapter, now)]?.key ?? 'finished';

describe('the first recipe', () => {
  const form = (title: boolean, ingredients: number, steps: number) =>
    facts({ path: '/recipe/new', form: { title, ingredients, steps } });

  it('leads from the plus to the saved recipe', () => {
    expect(keyAt('recipe', facts())).toBe('plus');
    expect(keyAt('recipe', facts({ path: '/recipe/import' }))).toBe('write');
    expect(keyAt('recipe', form(false, 0, 0))).toBe('name');
    expect(keyAt('recipe', form(true, 0, 0))).toBe('ingredient');
    expect(keyAt('recipe', form(true, 2, 0))).toBe('step');
    expect(keyAt('recipe', form(true, 2, 1))).toBe('save');
    expect(keyAt('recipe', facts({ recipes: 1 }))).toBe('finished');
  });

  it('says the right thing again after going back', () => {
    expect(keyAt('recipe', facts({ path: '/pantry' }))).toBe('plus');
    expect(keyAt('recipe', form(true, 0, 1))).toBe('ingredient');
  });

  it('counts only what is new since the start', () => {
    const base = { ...none, recipes: 4 };
    expect(keyAt('recipe', facts({ recipes: 4, base }))).toBe('plus');
    expect(keyAt('recipe', facts({ recipes: 5, base }))).toBe('finished');
  });
});

it('leads through cooking, the pantry and the shopping list', () => {
  expect(keyAt('cook', facts())).toBe('open');
  expect(keyAt('cook', facts({ path: '/recipe/new' }))).toBe('open');
  expect(keyAt('cook', facts({ path: '/recipe/abc' }))).toBe('start');
  expect(keyAt('cook', facts({ path: '/recipe/abc/cook' }))).toBe('next');
  expect(keyAt('cook', facts({ path: '/recipe/abc/cook', cookEnd: true }))).toBe('finished');
  expect(keyAt('pantry', facts({ path: '/pantry' }))).toBe('add');
  expect(keyAt('shopping', facts({ path: '/pantry' }))).toBe('open');
  const list = { path: '/pantry', shoppingOpen: true };
  expect(keyAt('shopping', facts(list))).toBe('add');
  expect(keyAt('shopping', facts({ ...list, shopping: 1 }))).toBe('tick');
  expect(keyAt('shopping', facts({ ...list, shopping: 1, ticked: 1 }))).toBe('finished');
});

it('is done with the backup only when there is one', () => {
  expect(keyAt('backup', facts({ path: '/settings/data' }))).toBe('make');
  expect(keyAt('backup', facts({ path: '/settings/data', automatic: true }))).toBe('finished');
});

it('offers the chapters that are left', () => {
  expect(nextChapter('recipe', ['recipe'])).toBe('cook');
  expect(nextChapter('backup', ['backup', 'recipe'])).toBe('cook');
  expect(nextChapter('cook', CHAPTER_IDS)).toBeNull();
});

it('has a text for every step and every help topic in every language', () => {
  for (const locale of [de, en, it_]) {
    for (const id of CHAPTER_IDS) {
      expect(Object.keys(locale.chapters[id].steps)).toEqual(
        CHAPTERS[id].steps.map((step) => step.key),
      );
    }
  }
  for (const locale of [helpDe, helpEn, helpIt]) {
    expect(Object.keys(locale.topics).sort()).toEqual(Object.keys(HELP_TOPICS).sort());
  }
});

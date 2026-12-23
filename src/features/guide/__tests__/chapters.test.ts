import de from '@/i18n/locales/de/guide.json';
import en from '@/i18n/locales/en/guide.json';
import it_ from '@/i18n/locales/it/guide.json';
import helpDe from '@/i18n/locales/de/help.json';
import helpEn from '@/i18n/locales/en/help.json';
import helpIt from '@/i18n/locales/it/help.json';
import { HELP_TOPICS } from '@/features/help/topics';

import { t } from 'i18next';

import { initI18n } from '@/i18n';

import {
  AI_IDS,
  BASIC_IDS,
  CHAPTER_IDS,
  CHAPTERS,
  currentStep,
  nextChapter,
  type ChapterId,
  type GuideFacts,
} from '../chapters';

const none = { recipes: 0, stock: 0, shopping: 0, ticked: 0 };
const facts = (extra: Partial<GuideFacts> = {}): GuideFacts => ({
  path: '/',
  ...none,
  base: none,
  skipped: [],
  signedIn: false,
  form: null,
  title: '',
  dialog: null,
  dialogText: '',
  dialogAmount: '',
  dialogPicked: false,
  dialogPhotos: 0,
  menu: null,
  start: null,
  startName: '',
  startText: '',
  aiFilled: false,
  shoppingOpen: false,
  listed: false,
  cookStep: 0,
  cookEnd: false,
  exported: false,
  automatic: false,
  ...extra,
});
const keyAt = (chapter: ChapterId, now: GuideFacts) =>
  CHAPTERS[chapter].steps[currentStep(chapter, now)]?.key ?? 'finished';

describe('the first recipe', () => {
  const form = (
    title: string,
    ingredients: number,
    steps: number,
    extra: Partial<GuideFacts> = {},
  ) => facts({ path: '/recipe/new', title, form: { ingredients, steps }, ...extra });

  it('leads through scrambled eggs, field by field, to the saved recipe', () => {
    const egg = { dialog: 'ingredient', dialogText: 'Eggs' } as const;
    const whisk = { dialog: 'step', dialogText: 'Whisk the eggs.' } as const;
    const way: [GuideFacts, string][] = [
      [facts(), 'plus'],
      [facts({ path: '/recipe/import' }), 'write'],
      [form('', 0, 0), 'name'],
      [form('Scrambled eggs', 0, 0), 'ingredient'],
      [form('Scrambled eggs', 0, 0, { dialog: 'ingredient' }), 'ingredientName'],
      [form('Scrambled eggs', 0, 0, egg), 'ingredientPick'],
      [form('Scrambled eggs', 0, 0, { ...egg, dialogPicked: true }), 'ingredientAmount'],
      [form('Scrambled eggs', 0, 0, { ...egg, dialogAmount: '3' }), 'ingredientKeep'],
      [form('Scrambled eggs', 1, 0), 'more'],
      [form('Scrambled eggs', 2, 0), 'step'],
      [form('Scrambled eggs', 2, 0, { dialog: 'step' }), 'stepText'],
      [form('Scrambled eggs', 2, 0, whisk), 'stepPhoto'],
      [form('Scrambled eggs', 2, 0, { ...whisk, dialogPhotos: 1 }), 'stepKeep'],
      [form('Scrambled eggs', 2, 1), 'save'],
      [facts({ recipes: 1 }), 'finished'],
    ];
    for (const [now, key] of way) expect(keyAt('recipe', now)).toBe(key);
  });

  it('lets the user pass over what is optional', () => {
    expect(keyAt('recipe', form('Eggs', 1, 0, { skipped: ['more'] }))).toBe('step');
  });

  it('says the right thing again after going back', () => {
    expect(keyAt('recipe', facts({ path: '/pantry' }))).toBe('plus');
    expect(keyAt('recipe', form('Eggs', 0, 1))).toBe('ingredient');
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
  const pantry = { path: '/pantry' };
  expect(keyAt('pantry', facts(pantry))).toBe('add');
  expect(keyAt('pantry', facts({ ...pantry, menu: 'stock' }))).toBe('type');
  const milk = { ...pantry, dialog: 'stock' } as const;
  expect(keyAt('pantry', facts(milk))).toBe('name');
  expect(keyAt('pantry', facts({ ...milk, dialogText: 'Milk' }))).toBe('amount');
  expect(keyAt('pantry', facts({ ...milk, dialogText: 'Milk', dialogAmount: '1' }))).toBe('keep');
  expect(keyAt('pantry', facts({ ...pantry, stock: 1 }))).toBe('finished');
  expect(keyAt('shopping', facts({ path: '/pantry' }))).toBe('open');
  const list = { path: '/pantry', shoppingOpen: true };
  expect(keyAt('shopping', facts(list))).toBe('add');
  expect(keyAt('shopping', facts({ ...list, shopping: 1 }))).toBe('tick');
  expect(keyAt('shopping', facts({ ...list, listed: true }))).toBe('tick');
  expect(keyAt('shopping', facts({ ...list, shopping: 1, ticked: 1 }))).toBe('finished');
});

it('is done with the backup only when there is one', () => {
  expect(keyAt('backup', facts({ path: '/settings/data' }))).toBe('make');
  expect(keyAt('backup', facts({ path: '/settings/data', automatic: true }))).toBe('finished');
});

it('leads through the lessons about the AI, which begin with signing in', () => {
  for (const id of AI_IDS) expect(keyAt(id, facts())).toBe('signIn');
  const on = { signedIn: true, path: '/recipe/import' };
  expect(keyAt('aiDraft', facts({ signedIn: true }))).toBe('plus');
  expect(keyAt('aiDraft', facts(on))).toBe('dish');
  expect(keyAt('aiDraft', facts({ ...on, startName: 'Soup' }))).toBe('draft');
  expect(keyAt('aiDraft', facts({ ...on, startName: 'Soup', start: 'draft' }))).toBe('compose');
  const text = 'Cucumber salad for two people, with yoghurt.';
  expect(keyAt('aiText', facts(on))).toBe('link');
  expect(keyAt('aiText', facts({ ...on, start: 'link' }))).toBe('paste');
  expect(keyAt('aiText', facts({ ...on, start: 'link', startText: text }))).toBe('read');
  expect(keyAt('aiText', facts({ ...on, start: 'questions' }))).toBe('answer');
  expect(keyAt('aiText', facts({ ...on, form: { ingredients: 4, steps: 3 } }))).toBe('save');
  const recipe = { signedIn: true, path: '/recipe/abc' };
  expect(keyAt('aiFill', facts(recipe))).toBe('menu');
  expect(keyAt('aiFill', facts({ ...recipe, path: '/recipe/abc/edit' }))).toBe('fill');
  expect(keyAt('aiFill', facts({ ...recipe, path: '/recipe/abc/edit', aiFilled: true }))).toBe(
    'finished',
  );
});

it('offers the chapters that are left', () => {
  expect(nextChapter('recipe', ['recipe'])).toBe('cook');
  expect(nextChapter('backup', ['backup', 'recipe'])).toBe('cook');
  expect(nextChapter('cook', BASIC_IDS)).toBe('aiDraft');
  expect(nextChapter('cook', CHAPTER_IDS)).toBeNull();
});

it('has a text for every step and every help topic in every language', async () => {
  await initI18n('en');
  for (const locale of [de, en, it_]) {
    for (const id of CHAPTER_IDS) {
      expect(Object.keys(locale.chapters[id].steps)).toEqual(
        CHAPTERS[id].steps.map((step) => step.key),
      );
    }
    // A name of a button comes from the button itself: every reference has to exist.
    for (const [, ns, key] of JSON.stringify(locale).matchAll(/\$t\((\w+):([\w.]+)\)/g)) {
      const named = t(`${ns}:${key}` as 'common:tabs.recipes', { lng: 'en' });
      expect(named).not.toContain(key);
    }
  }
  for (const locale of [helpDe, helpEn, helpIt]) {
    expect(Object.keys(locale.topics).sort()).toEqual(Object.keys(HELP_TOPICS).sort());
  }
});

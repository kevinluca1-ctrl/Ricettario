import {
  chatLines,
  fitPicture,
  ingredientColumns,
  PAGE_LOOKS,
  pageBreaks,
  previewPictures,
} from '../preview';
import type { ExportLine } from '../recipeText';
import type { RecipeDetail } from '@/db/repositories/recipes';

const line = (name: string, groupLabel: string | null = null): ExportLine => ({
  amount: null,
  name,
  notes: [],
  groupLabel,
});

it('shows a chat text without its marks', () => {
  expect(chatLines('*🍽 Pizza*\n_4 servings_\n\n• 2 * 3 g\n_a_b_')).toEqual([
    { text: '🍽 Pizza', look: 'bold' },
    { text: '4 servings', look: 'italic' },
    { text: '', look: 'plain' },
    { text: '• 2 * 3 g', look: 'plain' },
    { text: 'a_b', look: 'italic' },
  ]);
});

it('puts a group heading once and fills two columns evenly', () => {
  const lines = [line('Flour', 'Dough'), line('Water', 'Dough'), line('Tomato', 'Top')];
  expect(ingredientColumns(lines, 1)[0]?.map((row) => row.kind)).toEqual([
    'group',
    'line',
    'line',
    'group',
    'line',
  ]);
  expect(ingredientColumns(lines, 2).map((column) => column.length)).toEqual([3, 2]);
  expect(ingredientColumns([line('Salt')], 2)).toHaveLength(1);
  expect(ingredientColumns([], 2)).toEqual([[]]);
});

it('counts the pages', () => {
  const look = PAGE_LOOKS.print;
  const perPage = look.height - 2 * look.margin;
  expect(pageBreaks(0, look)).toEqual([]);
  expect(pageBreaks(perPage, look)).toEqual([]);
  expect(pageBreaks(perPage + 50, look)).toEqual([perPage]);
  expect(pageBreaks(perPage * 2.5, look)).toHaveLength(2);
});

it('keeps the shape of a picture within both limits', () => {
  expect(fitPicture(2, 200, 400)).toEqual({ width: 200, height: 100 });
  expect(fitPicture(0.5, 200, 100)).toEqual({ width: 50, height: 100 });
});

it('says a credit once per step and marks AI images', () => {
  const photo = (path: string, source: string) => ({
    uriLocal: path,
    width: 900,
    height: 400,
    source,
  });
  const detail = {
    photos: [],
    steps: [
      { photos: [photo('a', 'ai_illustration'), photo('b', 'ai_illustration')] },
      { photos: [] },
    ],
  } as unknown as RecipeDetail;
  const { cover, steps } = previewPictures(detail, 'AI image');
  expect(cover).toBeNull();
  expect(steps[0]?.map((one) => one.credit)).toEqual([null, 'AI image']);
  expect(steps[0]?.[0]).toMatchObject({ ratio: 2.25, wide: true });
  expect(steps[1]).toEqual([]);
});

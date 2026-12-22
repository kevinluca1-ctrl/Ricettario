// What the preview of an export draws (ExportPage). The sizes are those of recipeHtml.ts and
// recipeDocx.ts in points, so the drawn page is close to the file without making the file.
import type { RecipeDetail } from '@/db/repositories/recipes';
import { photoCredit } from '@/features/photos/credit';
import { isWide } from '@/lib/photoSize';

import { PAGE_SIZE } from './recipeHtml';
import type { ExportLine } from './recipeText';

export type PreviewKind = 'text' | 'print' | 'phone' | 'docx';

export type PageLook = {
  width: number;
  height: number;
  margin: number;
  title: number;
  heading: number;
  body: number;
  facts: number;
  small: number;
  tiny: number;
  /** Highest a photo gets. */
  cover: number;
  step: number;
};

const MM = 72 / 25.4;

export const PAGE_LOOKS: Record<Exclude<PreviewKind, 'text'>, PageLook> = {
  print: {
    ...PAGE_SIZE.print,
    margin: 18 * MM,
    title: 24,
    heading: 13,
    body: 11,
    facts: 11,
    small: 10,
    tiny: 8,
    cover: 90 * MM,
    step: 45 * MM,
  },
  phone: {
    ...PAGE_SIZE.phone,
    margin: 16,
    title: 23,
    heading: 17,
    body: 14,
    facts: 13,
    small: 12,
    tiny: 10,
    cover: 240,
    step: 190,
  },
  docx: {
    ...PAGE_SIZE.print,
    margin: 20 * MM,
    title: 24,
    heading: 13,
    body: 11,
    facts: 11,
    small: 10,
    tiny: 8,
    cover: 90 * MM,
    step: 60 * MM,
  },
};

/** A chat on a phone. */
export const CHAT_WIDTH = 360;

export type PreviewPicture = {
  /** As stored; resolved where it is drawn. */
  path: string;
  /** Width by height. */
  ratio: number;
  wide: boolean;
  credit: string | null;
};
export type PreviewPictures = {
  cover: PreviewPicture | null;
  /** In the order of the steps. */
  steps: readonly (readonly PreviewPicture[])[];
};

export function previewPictures(detail: RecipeDetail, aiLabel: string): PreviewPictures {
  const picture = (photo: RecipeDetail['photos'][number]): PreviewPicture => ({
    path: photo.uriLocal,
    ratio: photo.width && photo.height ? photo.width / photo.height : 4 / 3,
    wide: isWide(photo),
    credit: photo.source === 'ai_illustration' ? aiLabel : (photoCredit(photo)?.credit ?? null),
  });
  const cover = detail.photos[0];
  return {
    cover: cover ? picture(cover) : null,
    steps: detail.steps.map((step) => {
      const pictures = step.photos.map(picture);
      // The same credit under every photo of a step is said once, under the last.
      return pictures.map((one, i) =>
        pictures[i + 1]?.credit === one.credit ? { ...one, credit: null } : one,
      );
    }),
  };
}

/** Largest size within both limits; the picture keeps its shape. */
export function fitPicture(ratio: number, maxWidth: number, maxHeight: number) {
  const width = Math.min(maxWidth, maxHeight * ratio);
  return { width, height: width / ratio };
}

export type IngredientRow = { kind: 'group'; label: string } | { kind: 'line'; line: ExportLine };

/** Ingredients with their group headings, in one column or two of the same length. */
export function ingredientColumns(lines: readonly ExportLine[], columns: 1 | 2): IngredientRow[][] {
  const rows: IngredientRow[] = [];
  let group: string | null = null;
  for (const line of lines) {
    if (line.groupLabel && line.groupLabel !== group) {
      rows.push({ kind: 'group', label: line.groupLabel });
    }
    group = line.groupLabel;
    rows.push({ kind: 'line', line });
  }
  if (columns === 1 || rows.length < 2) return [rows];
  const half = Math.ceil(rows.length / 2);
  return [rows.slice(0, half), rows.slice(half)];
}

/** Heights at which one page ends and the next begins, for a content of this height. */
export function pageBreaks(contentHeight: number, look: PageLook): number[] {
  const perPage = look.height - 2 * look.margin;
  // A few points more do not make a page: the drawn text is not measured to the point.
  const pages = Math.max(1, Math.ceil((contentHeight - 8) / perPage));
  return Array.from({ length: pages - 1 }, (_, i) => perPage * (i + 1));
}

export type ChatLine = { text: string; look: 'bold' | 'italic' | 'plain' };

/** A chat shows *bold* and _italic_ lines without the marks. */
export function chatLines(text: string): ChatLine[] {
  return text.split('\n').map((line) => {
    const bold = /^\*(.+)\*$/.exec(line);
    if (bold?.[1]) return { text: bold[1], look: 'bold' };
    const italic = /^_(.+)_$/.exec(line);
    if (italic?.[1]) return { text: italic[1], look: 'italic' };
    return { text: line, look: 'plain' };
  });
}

// Step photos of a recipe page. Many sites leave them out of the machine-readable recipe
// (GialloZafferano names only the texts), so they are read from the page itself: the
// smallest part of the page that holds the text of one step, and little else, is that
// step's block, and its images are the step's photos. Pure: page text in, draft out.
import type { DraftRecipe, DraftStep } from './draft';
import { plainText, stepNumbers } from './jsonLd';

/** Most photos taken for one step. */
export const MAX_IMAGES_PER_STEP = 6;
/** Shorter texts ("Servire.") can stand anywhere on a page: no safe match. */
const MIN_KEY = 12;
/** How much other text a step's block may hold: a heading, "Step 3", a caption. */
const EXTRA_KEY = 80;
/** Smaller images are icons, stars and tracking pixels. */
const MIN_PIXELS = 100;

const VOID =
  /^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr|path|use|circle)$/;
const HIDDEN = /<(script|style|noscript|svg|head|nav|footer|form|iframe)\b[\s\S]*?<\/\1\s*>/gi;
const TOKEN = /<!--[\s\S]*?-->|<(\/?)([a-z][a-z0-9-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi;
/** Numbers that point to a photo of the step, as GialloZafferano marks them. */
const PHOTO_NUMBER = /\bnum-step\b/;

type Image = { at: number; url: string };
type Element = {
  tag: string;
  parent: Element | null;
  /** Where its text starts and ends in the letters of the whole page. */
  start: number;
  end: number;
  from: number;
  to: number;
};

/** Letters only: numbers, spaces and punctuation differ between the page and its data. */
function letters(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}]+/gu, '');
}

function attribute(attributes: string, name: string): string | null {
  const match = new RegExp(
    `(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`,
    'i',
  ).exec(attributes);
  return (match?.[1] ?? match?.[2] ?? match?.[3])?.trim() || null;
}

/** The largest image of a `srcset`: "a.jpg 300w, b.jpg 1024w" -> "b.jpg". */
function largest(srcset: string | null): string | null {
  let best: { url: string; size: number } | null = null;
  for (const part of srcset?.split(/,\s+/) ?? []) {
    const [url, size] = part.trim().split(/\s+/);
    const value = Number.parseFloat(size ?? '1');
    if (url && (!best || value > best.size)) best = { url, size: value };
  }
  return best?.url ?? null;
}

function photoUrl(attributes: string, base: string): string | null {
  for (const side of ['width', 'height']) {
    const size = Number(attribute(attributes, side) ?? NaN);
    if (size < MIN_PIXELS) return null;
  }
  // Pages that load images late keep the real address beside a placeholder.
  const candidates = [
    attribute(attributes, 'data-src'),
    attribute(attributes, 'data-lazy-src'),
    attribute(attributes, 'data-original'),
    attribute(attributes, 'src'),
    largest(attribute(attributes, 'data-srcset') ?? attribute(attributes, 'srcset')),
  ];
  for (const candidate of candidates) {
    if (!candidate || /^data:/i.test(candidate)) continue;
    try {
      const url = new URL(candidate.replace(/&amp;/g, '&'), base);
      if (!/^https?:$/.test(url.protocol) || /\.(?:svg|gif)$/i.test(url.pathname)) return null;
      return url.toString();
    } catch {
      // Not an address: try the next one.
    }
  }
  return null;
}

type Page = { source: string; key: string; elements: Element[]; images: Image[] };

function readPage(html: string, base: string): Page {
  const source = html.replace(HIDDEN, ' ');
  const elements: Element[] = [];
  const images: Image[] = [];
  const keys: string[] = [];
  let length = 0;
  let last = 0;
  let open: Element | null = null;
  const close = (until: Element | null, at: number) => {
    while (open && open !== until) {
      open.end = length;
      open.to = at;
      open = open.parent;
    }
  };
  for (const match of source.matchAll(TOKEN)) {
    const key = letters(plainText(source.slice(last, match.index)));
    if (key) keys.push(key);
    length += key.length;
    last = match.index + match[0].length;
    const tag = match[2]?.toLowerCase();
    if (!tag) continue;
    if (match[1]) {
      let target: Element | null = open;
      while (target && target.tag !== tag) target = target.parent;
      // A closing tag without its opening one closes nothing.
      if (target) close(target.parent, last);
      continue;
    }
    if (tag === 'img') {
      const url = photoUrl(match[3] ?? '', base);
      if (url) images.push({ at: match.index, url });
    }
    if (VOID.test(tag) || match[3]?.endsWith('/')) continue;
    if (tag === 'li') {
      // Lists may leave out the closing tag of an item: the next item ends it.
      let item: Element | null = open;
      while (item && !/^(?:li|ol|ul)$/.test(item.tag)) item = item.parent;
      if (item?.tag === 'li') close(item.parent, match.index);
    }
    const element: Element = {
      tag,
      parent: open,
      start: length,
      end: length,
      from: match.index,
      to: match.index,
    };
    elements.push(element);
    open = element;
  }
  close(null, source.length);
  return { source, key: keys.join(''), elements, images };
}

/** The text of a block without the numbers that point to its photos. */
function withoutPhotoNumbers(block: string): string | null {
  if (!PHOTO_NUMBER.test(block)) return null;
  const text = block.replace(
    /<span\b[^>]*\bnum-step\b[^>]*>(?:\s|[\d()]|<span\b[^>]*>|<\/span>(?=\s*<\/span>))*<\/span>/gi,
    // A bracket that slipped into the mark belongs to the sentence: "( 16)" goes as a whole.
    (mark) => ` ${mark.replace(/<[^>]*>|[^()]/g, '')} `,
  );
  return plainText(text)
    .replace(/\(\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:!?)])/g, '$1')
    .replace(/([.,;:])(?:\s*[,;:])+/g, '$1')
    .trim();
}

/**
 * Adds the photos the page shows beside its steps. A step that already has a photo keeps it,
 * and a photo that belongs to several steps (an advert, a divider) is left out.
 */
export function withStepImages(draft: DraftRecipe, html: string, base: string): DraftRecipe {
  const page = readPage(html, base);
  let searchFrom = 0;
  const places = draft.steps.map((step) => {
    const key = letters(step.text);
    if (key.length < MIN_KEY) return null;
    let at = page.key.indexOf(key, searchFrom);
    if (at < 0) at = page.key.indexOf(key);
    if (at < 0) return null;
    searchFrom = at + key.length;
    return { key, at, end: searchFrom };
  });
  const found = draft.steps.map((step, index): DraftStep => {
    const place = places[index];
    if (!place) return step;
    const { key, at, end } = place;
    // Outer elements come before inner ones: the last that fits is the smallest. One that also
    // holds the text of another step is a block of several steps, not of this one.
    const around = page.elements.filter(
      (item) =>
        item.start <= at &&
        item.end >= end &&
        item.end - item.start <= key.length + EXTRA_KEY &&
        !places.some(
          (other) => other && other.at !== at && other.at >= item.start && other.end <= item.end,
        ),
    );
    const inner = around.at(-1);
    const text = inner && withoutPhotoNumbers(page.source.slice(inner.from, inner.to));
    const cleaned = text && letters(text) === key ? { ...step, text, ...stepNumbers(text) } : step;
    if (step.imageUrls.length > 0) return cleaned;
    for (const block of around.reverse()) {
      const urls = page.images
        .filter((image) => image.at >= block.from && image.at < block.to)
        .map((image) => image.url);
      if (urls.length > 0) {
        return { ...cleaned, imageUrls: [...new Set(urls)].slice(0, MAX_IMAGES_PER_STEP) };
      }
    }
    return cleaned;
  });
  const uses = new Map<string, number>();
  for (const url of found.flatMap((step) => step.imageUrls))
    uses.set(url, (uses.get(url) ?? 0) + 1);
  return {
    ...draft,
    steps: found.map((step, index) =>
      step.imageUrls === draft.steps[index]?.imageUrls
        ? step
        : { ...step, imageUrls: step.imageUrls.filter((url) => uses.get(url) === 1) },
    ),
  };
}

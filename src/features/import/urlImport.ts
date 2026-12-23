// Website import on the phone: loads the page the user gave and reads its recipe
// (jsonLd.ts). Only that address is contacted; nothing else is sent.
import { userAgent } from '@/features/suggestions/online/wikidataClient';

import type { DraftEnvelope } from './draft';
import { jsonLdToDraft, plainText, type DraftQuestions } from './jsonLd';
import { withStepImages } from './stepImages';

export const PAGE_TIMEOUT_MS = 15000;
/** Recipe pages are 0.1 to 1 MB; anything far larger is not a recipe page. */
export const MAX_PAGE_CHARS = 5_000_000;

export type UrlImportError =
  /** No web address in what the user gave. */
  | 'invalid_url'
  /** No connection or no answer in time. */
  | 'offline'
  /** The site refuses automatic readers (401, 402, 403, 429). */
  | 'blocked'
  | 'not_found'
  /** A PDF, an image or another file instead of a page. */
  | 'not_html'
  | 'too_large'
  /** The page has no machine-readable recipe: the AI reader (Phase 3.5) or pasting the text. */
  | 'no_recipe';

export type UrlImportResult =
  | { ok: true; envelope: DraftEnvelope }
  | {
      ok: false;
      error: UrlImportError;
      url: string | null;
      /** Visible text of a page that loaded but had no usable recipe data: input for the AI reader. */
      text?: string;
    };

/** Visible text of a page: scripts, styles, menus and footers removed. */
export function pageText(html: string): string {
  return plainText(
    html.replace(/<(script|style|noscript|svg|head|nav|footer|form)\b[\s\S]*?<\/\1>/gi, ' '),
  );
}

/**
 * The first web address in a text: a pasted link, or what another app shares
 * ("Schau mal: https://www.chefkoch.de/rezepte/...").
 */
export function findUrl(text: string): string | null {
  const match = /https?:\/\/[^\s<>"'`]+/i.exec(text);
  if (!match) return null;
  const url = match[0].replace(/[.,;:!?)\]]+$/, '');
  try {
    const parsed = new URL(url);
    return parsed.hostname.includes('.') ? parsed.toString() : null;
  } catch {
    return null;
  }
}

type PageFetch = typeof fetch;

/** Loads a page and reads its recipe into a draft. Never throws. */
export async function importFromUrl(
  text: string,
  questions: DraftQuestions,
  options: { fetch?: PageFetch; timeoutMs?: number; now?: () => number } = {},
): Promise<UrlImportResult> {
  const url = findUrl(text);
  if (!url) return { ok: false, error: 'invalid_url', url: null };
  const get = options.fetch ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? PAGE_TIMEOUT_MS);
  let html: string;
  try {
    const response = await get(url, {
      signal: controller.signal,
      headers: { Accept: 'text/html,application/xhtml+xml', 'User-Agent': userAgent() },
    });
    if ([401, 402, 403, 429].includes(response.status)) return { ok: false, error: 'blocked', url };
    if (response.status === 404 || response.status === 410) {
      return { ok: false, error: 'not_found', url };
    }
    if (!response.ok) return { ok: false, error: 'offline', url };
    const type = response.headers.get('content-type') ?? '';
    if (type && !/html|xml/i.test(type)) return { ok: false, error: 'not_html', url };
    html = await response.text();
  } catch {
    return { ok: false, error: 'offline', url };
  } finally {
    clearTimeout(timer);
  }
  if (html.length > MAX_PAGE_CHARS) return { ok: false, error: 'too_large', url };

  const result = jsonLdToDraft(html, { url, questions });
  // A recipe block the app cannot use counts as none: the AI reader gets the page instead.
  if (!result.ok) return { ok: false, error: 'no_recipe', url, text: pageText(html) };
  return {
    ok: true,
    envelope: {
      draft: withStepImages(result.draft, html, url),
      reader: 'json_ld',
      promptVersion: null,
      model: null,
      createdAt: (options.now ?? Date.now)(),
    },
  };
}

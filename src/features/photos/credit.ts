// Credit line for photos that are not the user's own (docs/SOURCES.md): author and
// license as the source states them, shown in the viewer and later in exports.
import type { PhotoSource } from '@/db/schema/types';

export type CreditFields = {
  source: PhotoSource;
  author: string | null;
  license: string | null;
};

export type PhotoCredit = {
  source: Exclude<PhotoSource, 'own'>;
  /** "Jane Doe, CC BY-SA 4.0"; null when the source gave neither. */
  credit: string | null;
};

/** Removes HTML tags and entities that Commons metadata carries, and extra spaces. */
export function plainText(value: string | null): string | null {
  if (value === null) return null;
  const text = value
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
  return text || null;
}

/** What to credit for a photo, or null for the user's own photos. */
export function photoCredit(photo: CreditFields): PhotoCredit | null {
  if (photo.source === 'own') return null;
  const parts = [plainText(photo.author), plainText(photo.license)].filter(
    (part): part is string => part !== null,
  );
  return { source: photo.source, credit: parts.length > 0 ? parts.join(', ') : null };
}

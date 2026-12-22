// The name of a shared file. The recipe comes first: chats and file lists cut long names at the
// end. Then who shared it, if they want that, and the day, so a later version is told apart.
// Letters like ä and è stay; everything else becomes a hyphen, because some apps and links
// stumble over spaces and signs. Pure.
const TITLE_MAX = 60;
const NAME_MAX = 30;
const FALLBACK = 'Ricettario';

function words(text: string, max: number): string {
  const clean = text
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  if (clean.length <= max) return clean;
  // Cut between two words where there is a gap in the second half.
  const cut = clean.slice(0, max + 1);
  const gap = cut.lastIndexOf('-');
  return gap > max / 2 ? cut.slice(0, gap) : clean.slice(0, max);
}

const two = (value: number) => String(value).padStart(2, '0');

/** "Käsespätzle_Kevin_2026-12-22.pdf" */
export function shareFileName(
  title: string,
  extension: 'pdf' | 'docx',
  { author = null, date = new Date() }: { author?: string | null; date?: Date } = {},
): string {
  const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  const parts = [words(title, TITLE_MAX) || FALLBACK, words(author ?? '', NAME_MAX), day];
  return `${parts.filter(Boolean).join('_')}.${extension}`;
}

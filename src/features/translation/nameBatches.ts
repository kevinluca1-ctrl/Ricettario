import type { UnnamedItem } from '@/db/repositories/ownFoods';
import { SUPPORTED_LANGUAGES, type Language } from '@/i18n/languages';

/** Names per request; the function takes more, but a small answer is checked faster. */
export const MAX_NAMES = 60;

/** One request per language, with the names that miss it and were not tried yet. Pure. */
export function nameBatches(
  pending: readonly UnnamedItem[],
  tried: ReadonlySet<string>,
): { to: Language; items: UnnamedItem[] }[] {
  return SUPPORTED_LANGUAGES.flatMap((to) => {
    const items = pending
      .filter((item) => item.missing.includes(to) && !tried.has(`${item.kind}:${item.id}:${to}`))
      .slice(0, MAX_NAMES);
    return items.length > 0 ? [{ to, items }] : [];
  });
}

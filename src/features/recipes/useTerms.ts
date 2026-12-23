import { useCallback, useMemo } from 'react';

import { useCatalogQuery } from '@/db/DatabaseProvider';
import { listTerms, termLabel, unknownTermLabel } from '@/db/repositories/terms';
import { useLanguage } from '@/i18n/LanguageProvider';

/** All library terms plus a label lookup in the UI language. Unknown ids show as words. */
export function useTerms() {
  const { language } = useLanguage();
  const terms = useCatalogQuery('terms', listTerms);
  const byId = useMemo(() => new Map(terms.map((term) => [term.id, term])), [terms]);
  const label = useCallback(
    (id: string) => {
      const term = byId.get(id);
      return term ? termLabel(term, language) : unknownTermLabel(id);
    },
    [byId, language],
  );
  /** Without the explanation in brackets, for cards: "First course", not "First course (pasta)". */
  const shortLabel = useCallback((id: string) => label(id).replace(/ \([^)]*\)$/, ''), [label]);
  return { terms, byId, label, shortLabel, language };
}

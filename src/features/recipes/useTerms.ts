import { useCallback, useMemo } from 'react';

import { useDbQuery } from '@/db/DatabaseProvider';
import { listTerms, termLabel } from '@/db/repositories/terms';
import { useLanguage } from '@/i18n/LanguageProvider';

/** All library terms plus a label lookup in the UI language. Unknown ids show as they are. */
export function useTerms() {
  const { language } = useLanguage();
  const terms = useDbQuery(listTerms);
  const byId = useMemo(() => new Map(terms.map((term) => [term.id, term])), [terms]);
  const label = useCallback(
    (id: string) => {
      const term = byId.get(id);
      return term ? termLabel(term, language) : id;
    },
    [byId, language],
  );
  return { terms, byId, label, language };
}

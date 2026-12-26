import { useTranslation } from 'react-i18next';

import { workOf } from './batch';

/** "a.example" for its address; what is no address stays as it is. */
export function hostOf(link: string): string {
  return /^https?:\/\/(?:www\.)?([^/:?#]+)/i.exec(link)?.[1] ?? link;
}

/** What a recipe is called as long as it has no name: by its pages or its website. */
export function useRecipeWords() {
  const { t } = useTranslation('recipes');
  const pages = (count: number) => t('batch.pages', { count });
  return {
    pages,
    inside: (payload: string) => {
      const work = workOf(payload);
      return work.link ? hostOf(work.link) : pages(work.pages.length);
    },
  };
}

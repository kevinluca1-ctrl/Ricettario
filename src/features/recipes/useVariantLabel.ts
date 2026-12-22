import { useTranslation } from 'react-i18next';

import type { VariantGroupMember } from '@/db/repositories/variants';

/** "Original", or the kind of a variant. */
export function useVariantLabel() {
  const { t } = useTranslation('recipes');
  return (member: Pick<VariantGroupMember, 'variantType'>): string =>
    member.variantType ? t(`variant.types.${member.variantType}`) : t('variant.original');
}

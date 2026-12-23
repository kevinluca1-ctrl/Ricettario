import { useTranslation } from 'react-i18next';

import type { VariantGroupMember } from '@/db/repositories/variants';
import { BottomSheet, ListRow } from '@/ui';
import { useVariantLabel } from '../useVariantLabel';
import { VariantThumb } from './VariantThumb';

const SEPARATOR = ' · ';

type Props = {
  /** Empty: the sheet is closed. */
  members: readonly VariantGroupMember[];
  onOpen: (id: string) => void;
  onDismiss: () => void;
};

/** The original and its variants from the pill in the recipe list; a tap opens one. */
export function VariantSheet({ members, onOpen, onDismiss }: Props) {
  const { t } = useTranslation('recipes');
  const kindOf = useVariantLabel();
  return (
    <BottomSheet
      visible={members.length > 0}
      onDismiss={onDismiss}
      title={t('variant.group')}
      testID="variant-sheet"
    >
      {members.map((member) => (
        <ListRow
          key={member.id}
          start={<VariantThumb cover={member.cover} />}
          overline={member.otherTitle}
          title={member.title}
          description={[kindOf(member), member.variantSummary].filter(Boolean).join(SEPARATOR)}
          onPress={() => {
            onDismiss();
            onOpen(member.id);
          }}
          testID={`variant-row-${member.id}`}
        />
      ))}
    </BottomSheet>
  );
}

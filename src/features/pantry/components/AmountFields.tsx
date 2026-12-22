// An amount and its unit side by side: the field and a menu of units. Shared by every sheet that
// asks "how much". The menu list lets the first tap through while the keyboard is open.
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Menu } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';
import type { StepId } from '@/features/guide/chapters';
import { GuideTarget } from '@/features/guide/GuideTarget';
import { UNIT_GROUPS } from '@/features/recipes/units';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { spacing } from '@/theme';

export const AMOUNT_UNITS = [
  ...UNIT_GROUPS.weight,
  ...UNIT_GROUPS.volume,
  ...UNIT_GROUPS.spoons,
  ...UNIT_GROUPS.pieces,
] as const;

type Props = {
  label: string;
  quantity: string;
  onQuantity: (text: string) => void;
  unit: string | null;
  onUnit: (unit: string | null) => void;
  /** Allows "no unit" in the menu. */
  allowNone?: boolean;
  error?: boolean;
  testID: string;
  /** Step of the guide that asks for the amount. */
  guide?: StepId;
};

export function AmountFields({
  label,
  quantity,
  onQuantity,
  unit,
  onUnit,
  allowNone = false,
  error = false,
  testID,
  guide,
}: Props) {
  const { t } = useTranslation('pantry');
  const { unitLabel } = useRecipeFormat();
  const [open, setOpen] = useState(false);
  // Paper's menu plays its closing animation when it appears closed, and the end of it hides a menu
  // opened meanwhile, for good. A new menu for every opening has no such animation running.
  const [opening, setOpening] = useState(0);
  return (
    <View style={styles.row}>
      <GuideTarget at={guide ?? []} shape="pill" style={styles.quantity}>
        <StableTextInput
          label={label}
          value={quantity}
          keyboardType="decimal-pad"
          error={error}
          testID={`${testID}-quantity`}
          onChangeText={onQuantity}
        />
      </GuideTarget>
      <Menu
        key={opening}
        visible={open}
        onDismiss={() => setOpen(false)}
        anchor={
          <Button
            mode="outlined"
            icon="chevron-down"
            contentStyle={styles.unitContent}
            onPress={() => {
              setOpening(opening + 1);
              setOpen(true);
            }}
            testID={`${testID}-unit`}
          >
            {unit ? unitLabel(unit, 2) : t('dialog.unit')}
          </Button>
        }
      >
        <ScrollView style={styles.menu} keyboardShouldPersistTaps="handled">
          {allowNone ? (
            <Menu.Item
              title={t('dialog.noUnit')}
              onPress={() => {
                onUnit(null);
                setOpen(false);
              }}
            />
          ) : null}
          {AMOUNT_UNITS.map((code) => (
            <Menu.Item
              key={code}
              title={unitLabel(code, 2)}
              leadingIcon={unit === code ? 'check' : undefined}
              testID={`${testID}-unit-${code}`}
              onPress={() => {
                onUnit(code);
                setOpen(false);
              }}
            />
          ))}
        </ScrollView>
      </Menu>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  quantity: { flex: 1 },
  unitContent: { flexDirection: 'row-reverse' },
  menu: { maxHeight: 320 },
});

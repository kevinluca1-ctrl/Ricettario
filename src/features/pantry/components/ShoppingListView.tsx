import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Checkbox, List, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';
import type { ShoppingRow } from '@/db/repositories/pantry';
import { formatAmount } from '@/features/recipes/format';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { spacing } from '@/theme';

import { groupByAisle } from '../aisles';

type Props = {
  items: readonly ShoppingRow[];
  onToggle: (item: ShoppingRow) => void;
  onAdd: (name: string) => void;
  onMoveBought: () => void;
  onClearChecked: () => void;
  /** The open items with their amounts written out, for sharing as text. */
  onShare: (items: { amount: string | null; name: string }[]) => void;
};

export function ShoppingListView({
  items,
  onToggle,
  onAdd,
  onMoveBought,
  onClearChecked,
  onShare,
}: Props) {
  const { t } = useTranslation('pantry');
  const { language, unitLabel } = useRecipeFormat();
  const [text, setText] = useState('');
  const amountOf = (item: ShoppingRow) =>
    item.quantity === null
      ? null
      : `${formatAmount(item.quantity, item.unit, language)}${item.unit ? ` ${unitLabel(item.unit, item.quantity)}` : ''}`;
  const anyChecked = items.some((item) => item.checked);
  const submit = () => {
    if (text.trim() === '') return;
    onAdd(text.trim());
    setText('');
  };
  return (
    <View>
      <View style={styles.add}>
        <StableTextInput
          mode="outlined"
          label={t('shopping.addLabel')}
          value={text}
          onChangeText={setText}
          onSubmitEditing={submit}
          returnKeyType="done"
          style={styles.addInput}
          testID="shopping-add"
          right={<StableTextInput.Icon icon="plus" onPress={submit} testID="shopping-add-button" />}
        />
      </View>
      {groupByAisle(items).map((group) => (
        <View key={group.aisle} testID={`shopping-aisle-${group.aisle}`}>
          <Text variant="titleSmall" style={styles.aisle}>
            {t(`aisles.${group.aisle}`)}
          </Text>
          {group.items.map((item) => {
            const amount = amountOf(item);
            const recipes = item.recipeIds.length;
            return (
              <List.Item
                key={item.id}
                title={item.name}
                titleStyle={item.checked ? styles.done : undefined}
                description={[
                  amount,
                  recipes > 0 ? t('shopping.fromRecipes', { count: recipes }) : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                left={() => (
                  <Checkbox
                    status={item.checked ? 'checked' : 'unchecked'}
                    onPress={() => onToggle(item)}
                    testID={`shopping-check-${item.id}`}
                  />
                )}
                onPress={() => onToggle(item)}
                testID={`shopping-${item.id}`}
              />
            );
          })}
        </View>
      ))}
      {items.some((item) => !item.checked) ? (
        <View style={styles.actions}>
          <Button
            icon="share-variant-outline"
            onPress={() =>
              onShare(
                items
                  .filter((item) => !item.checked)
                  .map((item) => ({ amount: amountOf(item), name: item.name })),
              )
            }
            testID="shopping-share"
          >
            {t('shopping.share')}
          </Button>
        </View>
      ) : null}
      {anyChecked ? (
        <View style={styles.actions}>
          <Button
            mode="contained"
            icon="fridge-outline"
            onPress={onMoveBought}
            testID="shopping-move"
          >
            {t('shopping.moveBought')}
          </Button>
          <Button onPress={onClearChecked} testID="shopping-clear">
            {t('shopping.clearChecked')}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  add: { padding: spacing.md },
  addInput: {},
  actions: { padding: spacing.md, gap: spacing.sm },
  aisle: { paddingHorizontal: spacing.md, paddingTop: spacing.md },
  done: { textDecorationLine: 'line-through', opacity: 0.6 },
});

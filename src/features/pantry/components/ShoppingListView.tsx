import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Checkbox, List } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';
import type { ShoppingRow } from '@/db/repositories/pantry';
import { formatAmount } from '@/features/recipes/format';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { spacing } from '@/theme';

type Props = {
  items: readonly ShoppingRow[];
  onToggle: (item: ShoppingRow) => void;
  onAdd: (name: string) => void;
  onMoveBought: () => void;
  onClearChecked: () => void;
};

export function ShoppingListView({ items, onToggle, onAdd, onMoveBought, onClearChecked }: Props) {
  const { t } = useTranslation('pantry');
  const { language, unitLabel } = useRecipeFormat();
  const [text, setText] = useState('');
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
      {items.map((item) => {
        const amount =
          item.quantity === null
            ? null
            : `${formatAmount(item.quantity, item.unit, language)}${item.unit ? ` ${unitLabel(item.unit, item.quantity)}` : ''}`;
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
  done: { textDecorationLine: 'line-through', opacity: 0.6 },
});

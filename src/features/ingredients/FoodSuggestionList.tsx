// Known foods that match what is being typed, below the field. Used wherever a food is named.
import { localizedName, type IngredientRow } from '@/db/repositories/ingredients';
import { foodIcon } from '@/features/pantry/foodIcons';
import type { Language } from '@/i18n';
import { Card, ListRow } from '@/ui';

type Props = {
  foods: readonly IngredientRow[];
  language: Language;
  onPick: (food: IngredientRow, name: string) => void;
  /** Row ids become `${testID}-${food.id}`. */
  testID?: string;
};

export function FoodSuggestionList({ foods, language, onPick, testID }: Props) {
  if (foods.length === 0) return null;
  return (
    <Card quiet>
      {foods.map((food, index) => {
        const name = localizedName(food.names, language);
        return (
          <ListRow
            key={food.id}
            plain
            divider={index > 0}
            icon={foodIcon(food.category)}
            title={name}
            onPress={() => onPick(food, name)}
            testID={testID ? `${testID}-${food.id}` : undefined}
          />
        );
      })}
    </Card>
  );
}

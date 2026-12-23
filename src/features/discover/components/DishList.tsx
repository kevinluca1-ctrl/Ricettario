import { router } from 'expo-router';
import { useState } from 'react';
import { Button } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { DishRow } from '@/db/repositories/dishes';
import { localizedName } from '@/db/repositories/ingredients';
import { useAtlas } from '@/features/atlas/useAtlas';
import { useTerms } from '@/features/recipes/useTerms';
import { Card, ListRow } from '@/ui';

type Props = {
  dishes: readonly { dish: DishRow; note?: string }[];
  /** Rows before "show all". */
  limit?: number;
  testID?: string;
};

/** Dishes of the built-in library: a name to look up or write down, not a recipe. */
export function DishList({ dishes, limit = 6, testID }: Props) {
  const { t } = useTranslation('discover');
  const { language, placeName } = useAtlas();
  const { shortLabel } = useTerms();
  const [all, setAll] = useState(false);
  const shown = all ? dishes : dishes.slice(0, limit);
  return (
    <Card testID={testID}>
      {shown.map(({ dish, note }, index) => (
        <ListRow
          key={dish.id}
          divider={index > 0}
          icon="silverware-fork-knife"
          title={localizedName(dish.names, language)}
          description={
            note ??
            [dish.course && shortLabel(dish.course), dish.placeId && placeName(dish.placeId)]
              .filter(Boolean)
              .join(' · ')
          }
          onPress={() => router.push({ pathname: '/discover/dish/[id]', params: { id: dish.id } })}
          testID={`dish-${dish.id}`}
        />
      ))}
      {!all && dishes.length > limit ? (
        <Button onPress={() => setAll(true)} testID={testID ? `${testID}-all` : undefined}>
          {t('showAll', { count: dishes.length })}
        </Button>
      ) : null}
    </Card>
  );
}

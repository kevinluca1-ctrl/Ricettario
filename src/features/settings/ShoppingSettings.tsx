import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useDbQuery } from '@/db/DatabaseProvider';
import { listUnnamed } from '@/db/repositories/ownFoods';
import { LOOKUP_REGIONS } from '@/features/barcode/regions';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { Card, ChoiceSheet, ListRow, SwitchRow } from '@/ui';

export function ShoppingSettings() {
  const { t } = useTranslation();
  const { t: tp } = useTranslation('pantry');
  const { askPriceOnCheck, scanRegion, householdItems, setPreference } = usePreferences();
  const [choosing, setChoosing] = useState(false);
  const unnamed = useDbQuery(listUnnamed).filter((item) => item.kind === 'ingredient').length;

  return (
    <>
      <Card>
        <ListRow
          icon="tag-multiple-outline"
          title={t('settings.shopping.prices')}
          description={t('settings.shopping.pricesDescription')}
          onPress={() => router.push('/pantry/prices')}
          testID="settings-prices"
        />
        <ListRow
          divider
          icon="food-variant"
          title={tp('foods.title')}
          description={
            unnamed > 0 ? tp('foods.unnamed', { count: unnamed }) : tp('foods.description')
          }
          onPress={() => router.push('/pantry/foods')}
          testID="settings-foods"
        />
        <ListRow
          divider
          icon="home-outline"
          title={tp('homes.title')}
          onPress={() => router.push('/pantry/homes')}
          testID="settings-homes"
        />
      </Card>
      <Card>
        <SwitchRow
          icon="tag-outline"
          title={t('settings.shopping.askPrice')}
          description={t('settings.shopping.askPriceDescription')}
          value={askPriceOnCheck}
          onChange={(value) => setPreference('askPriceOnCheck', value)}
          testID="toggle-ask-price"
        />
        <SwitchRow
          divider
          icon="spray-bottle"
          title={t('settings.shopping.household')}
          description={t('settings.shopping.householdDescription')}
          value={householdItems === 'on'}
          onChange={(value) => setPreference('householdItems', value ? 'on' : 'off')}
          testID="toggle-household"
        />
        <ListRow
          divider
          icon="barcode-scan"
          title={t('settings.shopping.region')}
          description={t('settings.shopping.regionDescription')}
          value={tp(`regions.${scanRegion}`)}
          onPress={() => setChoosing(true)}
          testID="settings-region"
        />
      </Card>
      <ChoiceSheet
        visible={choosing}
        title={t('settings.shopping.region')}
        value={scanRegion}
        options={LOOKUP_REGIONS.map((region) => ({
          value: region,
          label: tp(`regions.${region}`),
          testID: `settings-region-${region}`,
        }))}
        onChange={(region) => setPreference('scanRegion', region)}
        onDismiss={() => setChoosing(false)}
      />
    </>
  );
}

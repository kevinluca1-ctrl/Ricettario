import { router, Stack } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { Button } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/ui';

const nothing = () => null;

/** In place of a screen whose recipe, dish or address does not exist (any more). */
export function MissingPage({ kind = 'page' }: { kind?: 'page' | 'recipe' }) {
  const { t } = useTranslation();
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Stack.Screen
        options={{
          title: '',
          headerTransparent: false,
          headerBackVisible: true,
          headerLeft: undefined,
          headerRight: nothing,
        }}
      />
      <EmptyState
        icon={kind === 'recipe' ? 'book-remove-outline' : 'compass-off-outline'}
        title={t(`missing.${kind}.title`)}
        body={t(`missing.${kind}.body`)}
        testID={`missing-${kind}`}
      >
        <Button mode="contained" onPress={() => router.dismissTo('/')} testID="missing-home">
          {t('error.home')}
        </Button>
        {kind === 'recipe' ? (
          <Button
            mode="outlined"
            icon="trash-can-outline"
            onPress={() => router.replace('/trash')}
            testID="missing-trash"
          >
            {t('missing.recipe.trash')}
          </Button>
        ) : null}
      </EmptyState>
    </ScrollView>
  );
}

const styles = StyleSheet.create({ page: { flexGrow: 1, justifyContent: 'center' } });

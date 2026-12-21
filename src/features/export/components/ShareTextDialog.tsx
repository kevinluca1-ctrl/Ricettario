// "Share as text": the recipe in a chat-friendly layout, in the language and with the
// optional blocks the user picks, handed to the system share sheet.
import { useMemo, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { Button, Chip, Dialog, Portal, Switch, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { FamilyView } from '@/db/repositories/families';
import { alsoKnownAs as familyNames } from '@/db/repositories/families';
import { localizedName } from '@/db/repositories/ingredients';
import type { RecipeDetail } from '@/db/repositories/recipes';
import { useAtlas } from '@/features/atlas/useAtlas';
import type { NutritionInput } from '@/features/nutrition/computeNutrition';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { SUPPORTED_LANGUAGES, type Language } from '@/i18n/languages';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';

import { buildRecipeExport } from '../buildExport';
import { exportLabels, exportRecipeWords } from '../labels';
import { recipeToText } from '../recipeText';

type Props = {
  visible: boolean;
  detail: RecipeDetail;
  servings: number;
  nutritionInputs: readonly NutritionInput[];
  family: FamilyView | null;
  onDismiss: () => void;
  /** Replaces the system share sheet (tests). */
  share?: (message: string) => Promise<unknown>;
};

export function ShareTextDialog({
  visible,
  detail,
  servings,
  nutritionInputs,
  family,
  onDismiss,
  share = (message) => Share.share({ message }),
}: Props) {
  const { t } = useTranslation('export');
  const { t: tc } = useTranslation();
  const { language: uiLanguage } = useLanguage();
  const { unitSystem } = usePreferences();
  const { places } = useAtlas();
  const [language, setLanguage] = useState<Language>(uiLanguage);
  const [macros, setMacros] = useState(true);
  const [origin, setOrigin] = useState(true);
  const [aka, setAka] = useState(true);

  const text = useMemo(() => {
    const words = exportRecipeWords(language);
    const primary = detail.origins.find((o) => o.role === 'primary') ?? detail.origins[0];
    const place = primary ? places.byId.get(primary.placeId) : undefined;
    const exported = buildRecipeExport(detail, {
      language,
      servings,
      unitSystem,
      ...words,
      macros,
      origin,
      alsoKnownAs: aka,
      nutritionInputs,
      originName: place ? localizedName(place.names, language) : null,
      alsoKnownAsNames: family ? familyNames(family, detail.recipe) : [],
    });
    return recipeToText(exported, exportLabels(language, detail.recipe.difficulty));
  }, [
    aka,
    detail,
    family,
    language,
    macros,
    nutritionInputs,
    origin,
    places,
    servings,
    unitSystem,
  ]);

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss}>
        <Dialog.Title>{t('title')}</Dialog.Title>
        <Dialog.Content style={styles.content}>
          <Text variant="labelMedium">{t('language')}</Text>
          <View style={styles.chips}>
            {SUPPORTED_LANGUAGES.map((code) => (
              <Chip
                key={code}
                selected={language === code}
                showSelectedOverlay
                onPress={() => setLanguage(code)}
                testID={`share-language-${code}`}
              >
                {tc(`language.${code}`)}
              </Chip>
            ))}
          </View>
          <Text variant="labelMedium">{t('include')}</Text>
          <IncludeRow
            label={t('macros')}
            value={macros}
            onChange={setMacros}
            testID="share-include-macros"
          />
          <IncludeRow
            label={t('origin')}
            value={origin}
            onChange={setOrigin}
            testID="share-include-origin"
          />
          <IncludeRow
            label={t('alsoKnownAs')}
            value={aka}
            onChange={setAka}
            testID="share-include-aka"
          />
          <Text variant="bodySmall">{t('copyHint')}</Text>
        </Dialog.Content>
        <Dialog.Actions>
          <Button
            onPress={() => {
              void share(text);
              onDismiss();
            }}
            testID="share-text-send"
          >
            {t('share')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.sm },
  chips: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switchLabel: { flex: 1 },
});

function IncludeRow({
  label,
  value,
  onChange,
  testID,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  testID: string;
}) {
  return (
    <View style={styles.switchRow}>
      <Text style={styles.switchLabel}>{label}</Text>
      <Switch value={value} onValueChange={onChange} testID={testID} />
    </View>
  );
}

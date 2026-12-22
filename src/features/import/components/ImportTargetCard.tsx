import { Stack } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { HelperText } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbQuery } from '@/db/DatabaseProvider';
import { getRecipe, listRecipes } from '@/db/repositories/recipes';
import { VARIANT_TYPES } from '@/db/schema/types';
import { PickDialog } from '@/features/profile/PickDialog';
import { useTitleChoice } from '@/features/titles/useTitles';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { Card, ListRow, Segmented, StableTextInput } from '@/ui';
import { NEW_RECIPE, TARGET_KINDS, translationLanguages } from '../target';
import type { ImportTarget, TargetKind } from '../target';

const ICONS: Record<TargetKind, string> = {
  recipe: 'book-plus-outline',
  variant: 'source-branch',
  translation: 'translate',
};

type Props = {
  target: ImportTarget;
  onChange: (target: ImportTarget) => void;
  /** The source is read already: a recipe or a variant, folded to one line at first. */
  reviewing?: boolean;
  error?: string | null;
};

/** What comes out of the import: a new recipe, a variant or a translation of one. */
export function ImportTargetCard({ target, onChange, reviewing = false, error }: Props) {
  const { t } = useTranslation('recipes');
  const { t: tc } = useTranslation();
  const { language } = useLanguage();
  const choice = useTitleChoice();
  const [open, setOpen] = useState(!reviewing);
  /** The kind that waits for its recipe while the picker is open. */
  const [picking, setPicking] = useState<TargetKind | null>(null);
  const recipes = useDbQuery(useCallback((db) => listRecipes(db, {}, choice), [choice]));
  const of = target.kind === 'recipe' ? null : target.of;
  const original = useDbQuery(
    useCallback((db) => (of ? getRecipe(db, of)?.recipe.languageOriginal : null), [of]),
  );
  const languageOf = useDbQuery(
    useCallback((db) => (id: string) => getRecipe(db, id)?.recipe.languageOriginal, []),
  );
  const title = recipes.find((recipe) => recipe.id === of)?.title ?? '';

  const choose = (kind: TargetKind, id: string) => {
    if (kind === 'variant') {
      onChange(
        target.kind === 'variant'
          ? { ...target, of: id }
          : { kind, of: id, variantType: 'personal', summary: '' },
      );
      return;
    }
    const [to] = translationLanguages(languageOf(id), language);
    if (to) onChange({ kind: 'translation', of: id, to });
  };
  const pickKind = (kind: TargetKind) => {
    if (kind === target.kind) return;
    if (kind === 'recipe') onChange(NEW_RECIPE);
    else if (of) choose(kind, of);
    else setPicking(kind);
  };
  // Without a recipe there is nothing to vary or translate.
  const kinds = TARGET_KINDS.filter(
    (kind) => kind === 'recipe' || (recipes.length > 0 && !(reviewing && kind === 'translation')),
  );
  if (kinds.length === 1) return null;
  const summary =
    target.kind === 'recipe' ? t('target.recipe') : t(`target.${target.kind}Of`, { title });

  return (
    <Card testID="import-target">
      <Stack.Screen
        options={{
          title: target.kind === 'recipe' ? t('import.title') : t(`target.${target.kind}`),
        }}
      />
      {reviewing ? (
        <ListRow
          icon={ICONS[target.kind]}
          title={summary}
          description={t('target.title')}
          expanded={open}
          onPress={() => setOpen(!open)}
          testID="target-toggle"
        />
      ) : null}
      {open ? (
        <View style={styles.body}>
          <Segmented
            value={target.kind}
            onChange={pickKind}
            options={kinds.map((kind) => ({
              value: kind,
              label: t(`target.${kind}`),
              testID: `target-${kind}`,
            }))}
          />
          {target.kind !== 'recipe' ? (
            <View style={styles.row}>
              <ListRow
                icon={ICONS[target.kind]}
                title={title}
                description={t(`target.${target.kind}From`)}
                onPress={() => setPicking(target.kind)}
                testID="target-of"
              />
            </View>
          ) : null}
          {target.kind === 'variant' ? (
            <>
              <Segmented
                value={target.variantType}
                onChange={(variantType) => onChange({ ...target, variantType })}
                options={VARIANT_TYPES.map((type) => ({
                  value: type,
                  label: t(`variant.types.${type}`),
                  testID: `target-type-${type}`,
                }))}
              />
              <StableTextInput
                label={t('variant.summary')}
                value={target.summary}
                onChangeText={(text) => onChange({ ...target, summary: text })}
                multiline
                testID="target-summary"
              />
            </>
          ) : null}
          {target.kind === 'translation' ? (
            <Segmented
              value={target.to}
              onChange={(to) => onChange({ ...target, to })}
              options={translationLanguages(original, language).map((to) => ({
                value: to,
                label: tc(`language.${to}`),
                testID: `target-to-${to}`,
              }))}
            />
          ) : null}
          {error ? (
            <HelperText type="error" testID="target-error">
              {error}
            </HelperText>
          ) : null}
        </View>
      ) : null}
      {picking ? (
        <PickDialog
          title={t('target.pick')}
          options={recipes.map((recipe) => ({
            id: recipe.id,
            label: recipe.title,
            overline: recipe.otherTitle,
            description: recipe.parentTitle
              ? t('list.variantOf', { title: recipe.parentTitle })
              : undefined,
          }))}
          value={of}
          onPick={(id) => {
            if (id) choose(picking, id);
          }}
          onDismiss={() => setPicking(null)}
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.md, gap: 12 },
  // The row brings its own padding.
  row: { marginHorizontal: -spacing.md },
});

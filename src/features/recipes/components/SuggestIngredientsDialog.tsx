import { useState } from 'react';
import { ScrollView } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDb } from '@/db/DatabaseProvider';
import { listPlaces, listThemes } from '@/db/repositories/atlas';
import { listIngredients } from '@/db/repositories/ingredients';
import { listTerms } from '@/db/repositories/terms';
import { useAiAccess } from '@/features/account/useAiAccess';
import { suggestIngredientsWithAi, type AiError } from '@/features/import/ai/aiClient';
import type { Catalog } from '@/features/import/mapDraft';
import type { Language } from '@/i18n/languages';
import { spacing } from '@/theme';
import { ListRow } from '@/ui';

import type { IngredientFormItem } from '../form';
import {
  proposalsFromSuggestion,
  withoutExisting,
  type IngredientProposal,
} from '../suggestIngredients';
import { useRecipeFormat } from '../useRecipeFormat';

type Props = {
  visible: boolean;
  title: string;
  servings: number | null;
  steps: string[];
  /** Names of the ingredients the recipe already has. */
  existing: string[];
  /** Language the recipe is written in: the new lines are written in it too. */
  language: Language;
  onAdd: (rows: IngredientFormItem[]) => void;
  onDismiss: () => void;
};

type State =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; error: AiError }
  | { status: 'done'; proposals: IngredientProposal[] };

/**
 * "Suggest ingredients with AI" (docs/adr/0009 family): the user taps Suggest, sees the
 * proposed lines and ticks the ones to add. Nothing enters the form before "Add". Context
 * (database, account, language) is read here, outside the Portal, which has none.
 */
export function SuggestIngredientsDialog(props: Props) {
  const db = useDb();
  const { blocked } = useAiAccess();
  const { language: appLanguage, unitLabel } = useRecipeFormat();
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const [state, setState] = useState<State>({ status: 'idle' });
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const { visible, title, servings, steps, existing, language, onAdd, onDismiss } = props;

  const close = () => {
    setState({ status: 'idle' });
    setPicked({});
    onDismiss();
  };

  const run = async () => {
    setState({ status: 'loading' });
    const result = await suggestIngredientsWithAi({
      title: title.trim(),
      servings,
      steps: steps.map((step) => step.trim()).filter(Boolean),
      existing,
      uiLanguage: language,
    });
    if (!result.ok) {
      setState({ status: 'error', error: result.error });
      return;
    }
    const catalog: Catalog = {
      ingredients: listIngredients(db),
      terms: listTerms(db),
      places: listPlaces(db),
      themes: listThemes(db),
    };
    const proposals = proposalsFromSuggestion(withoutExisting(result.data.ingredients, existing), {
      title: title.trim(),
      language,
      appLanguage,
      catalog,
    });
    setPicked(Object.fromEntries(proposals.map((proposal) => [proposal.row.key, true])));
    setState({ status: 'done', proposals });
  };

  const lineText = (row: IngredientFormItem) => {
    const quantity = row.quantity.trim();
    const unit = row.unit ? unitLabel(row.unit, Number.parseFloat(quantity) || 2) : '';
    const amount = [quantity, unit].filter(Boolean).join(' ');
    const prep = row.preparation.trim();
    return `${amount ? `${amount} ` : ''}${row.rawText}${prep ? `, ${prep}` : ''}`;
  };

  const chosen =
    state.status === 'done'
      ? state.proposals.filter((proposal) => picked[proposal.row.key]).map((p) => p.row)
      : [];
  const noTitle = title.trim() === '';

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={close} testID="suggest-ingredients-dialog">
        <Dialog.Title>{t('suggestIngredients.title')}</Dialog.Title>
        <Dialog.ScrollArea style={styles.area}>
          <ScrollView contentContainerStyle={styles.content}>
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              {t('suggestIngredients.body')}
            </Text>
            {noTitle ? (
              <HelperText type="info" testID="suggest-needs-title">
                {t('suggestIngredients.needsTitle')}
              </HelperText>
            ) : null}
            {blocked !== null ? (
              <HelperText type="info" testID="suggest-sign-in">
                {t(`import.errors.${blocked}`)}
              </HelperText>
            ) : null}
            {state.status === 'error' ? (
              <HelperText type="error" testID="suggest-error">
                {t(`import.errors.${state.error}`)}
              </HelperText>
            ) : null}
            {state.status === 'done' && state.proposals.length === 0 ? (
              <Text testID="suggest-none">{t('suggestIngredients.none')}</Text>
            ) : null}
            {state.status === 'done'
              ? state.proposals.map((proposal, index) => (
                  <ListRow
                    key={proposal.row.key}
                    flush
                    choice="many"
                    selected={picked[proposal.row.key] === true}
                    title={lineText(proposal.row)}
                    description={
                      proposal.basis === 'steps'
                        ? t('suggestIngredients.fromSteps')
                        : proposal.basis === 'estimate'
                          ? t('suggestIngredients.estimate')
                          : t('suggestIngredients.noAmount')
                    }
                    onPress={() =>
                      setPicked((current) => ({
                        ...current,
                        [proposal.row.key]: !current[proposal.row.key],
                      }))
                    }
                    testID={`suggest-line-${index}`}
                  />
                ))
              : null}
            {state.status === 'done' && state.proposals.length > 0 ? (
              <HelperText type="info">{t('suggestIngredients.note')}</HelperText>
            ) : null}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={close} testID="suggest-close">
            {t('suggestIngredients.close')}
          </Button>
          {state.status === 'done' && state.proposals.length > 0 ? (
            <Button
              mode="contained"
              disabled={chosen.length === 0}
              onPress={() => {
                onAdd(chosen);
                close();
              }}
              testID="suggest-add"
            >
              {t('suggestIngredients.add', { count: chosen.length })}
            </Button>
          ) : (
            <Button
              mode="contained"
              loading={state.status === 'loading'}
              disabled={state.status === 'loading' || blocked !== null || noTitle}
              onPress={() => void run()}
              testID="suggest-run"
            >
              {state.status === 'loading'
                ? t('suggestIngredients.working')
                : t('suggestIngredients.run')}
            </Button>
          )}
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = {
  area: { paddingHorizontal: 0, maxHeight: 420 },
  content: { paddingHorizontal: spacing.md, gap: spacing.xs },
  basis: (color: string) => ({ color, marginLeft: spacing.lg, marginTop: -spacing.sm }),
};

import { type ReactNode, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useCatalogQuery, useDbQuery } from '@/db/DatabaseProvider';
import { listArchiveDishes, listDishes } from '@/db/repositories/dishes';
import type { StepId } from '@/features/guide/chapters';
import { GuideTarget } from '@/features/guide/GuideTarget';
import { useAiPaused, useGuideFact } from '@/features/guide/store';
import { archiveCandidates, dishCandidates } from '@/features/suggestions/candidates';
import { matchDishes, normalizeName } from '@/features/suggestions/match';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import type { ImportTarget } from '../target';
import { FormScroll, CardGroup, Chip, ListRow, StableTextInput } from '@/ui';

/** The ways to a new recipe that open below their line on the start screen. */
const DISH_METHODS = ['draft', 'find'] as const;
const SOURCE_METHODS = ['dictate', 'link', 'files', 'apps'] as const;
export type StartMethod = (typeof DISH_METHODS)[number] | (typeof SOURCE_METHODS)[number];

const NEEDS_AI: readonly StartMethod[] = ['draft', 'find', 'dictate', 'files'];
const METHOD_STEPS: Partial<Record<StartMethod, StepId>> = {
  draft: 'aiDraft.draft',
  link: 'aiText.link',
};

const DISH_CHIPS = 4;
/** A match this good means "that is the dish" (starts with the typed text). */
const SAME_DISH = 80;

type Props = {
  /** What the import becomes. */
  target: ImportTarget;
  /** The card that sets the target, at the top. */
  header: ReactNode;
  name: string;
  onNameChange: (name: string) => void;
  open: StartMethod | null;
  onOpen: (method: StartMethod | null) => void;
  /** Something is being read or written: the choice stays as it is. */
  busy: boolean;
  onWrite: () => void;
  onRecognize: () => void;
  /** Many recipes at once (docs/adr/0041). */
  onSeveral: () => void;
  onOpenRecipe: (id: string) => void;
  /** Content of the open method. */
  children: ReactNode;
};

const ICONS: Record<StartMethod, string> = {
  draft: 'creation-outline',
  find: 'magnify',
  dictate: 'microphone-outline',
  link: 'link-variant',
  files: 'file-image-outline',
  apps: 'file-import-outline',
};

/**
 * The one start for every new recipe (docs/adr/0015): name a dish and let the AI write it, find
 * a tested recipe or write it yourself; or bring a recipe that exists already.
 */
export function StartStep({
  target,
  header,
  name,
  onNameChange,
  open,
  onOpen,
  busy,
  onWrite,
  onRecognize,
  onSeveral,
  onOpenRecipe,
  children,
}: Props) {
  const { t } = useTranslation('recipes');
  const { language } = useLanguage();
  const dishes = useCatalogQuery('dishes', listDishes);
  const archive = useDbQuery(listArchiveDishes);
  const known = useMemo(() => dishCandidates(dishes, language), [dishes, language]);
  const mine = useMemo(() => archiveCandidates(archive), [archive]);

  const typed = normalizeName(name);
  const chips = matchDishes(name, known, DISH_CHIPS).filter(
    (match) => normalizeName(match.label) !== typed,
  );
  // A variant is a second recipe of the same dish on purpose.
  const own =
    target.kind === 'recipe'
      ? matchDishes(name, mine, 1).find((match) => match.score >= SAME_DISH)
      : undefined;
  // A translation needs the recipe itself in the other language, not just a dish.
  const translating = target.kind === 'translation';

  useGuideFact('startName', name);
  // A lesson about the basics shows only what works without the AI.
  const aiPaused = useAiPaused();
  const offered = (keys: readonly StartMethod[]) =>
    keys.filter((key) => !(aiPaused && NEEDS_AI.includes(key)));

  const method = (key: StartMethod, divider: boolean) => (
    <View key={key}>
      <GuideTarget at={METHOD_STEPS[key] ?? []} shape="row">
        <ListRow
          divider={divider}
          icon={ICONS[key]}
          title={t(`start.${key}.title`)}
          description={t(`start.${key}.hint`)}
          expanded={open === key}
          disabled={busy && open !== key}
          onPress={() => (busy ? undefined : onOpen(open === key ? null : key))}
          testID={`start-${key}`}
        />
      </GuideTarget>
      {open === key ? <View style={styles.open}>{children}</View> : null}
    </View>
  );

  return (
    <FormScroll contentContainerStyle={styles.content}>
      {aiPaused ? null : header}
      {translating ? null : (
        <CardGroup title={t('start.dishTitle')}>
          <View style={styles.name}>
            <GuideTarget at="aiDraft.dish" shape="pill">
              <StableTextInput
                label={t('start.name')}
                value={name}
                onChangeText={onNameChange}
                disabled={busy}
                testID="start-name"
              />
            </GuideTarget>
            {chips.length > 0 ? (
              <View style={styles.chips} testID="start-dishes">
                {chips.map((match) => (
                  <Chip
                    key={match.id}
                    onPress={() => onNameChange(match.label)}
                    disabled={busy}
                    testID={`start-dish-${match.id}`}
                  >
                    {match.label}
                  </Chip>
                ))}
              </View>
            ) : null}
          </View>
          {own ? (
            <ListRow
              divider
              icon="book-open-variant"
              title={t('start.own', { title: own.label })}
              description={t('start.ownHint')}
              onPress={() => onOpenRecipe(own.id)}
              testID="start-own"
            />
          ) : null}
          {offered(DISH_METHODS).map((key) => method(key, true))}
          <GuideTarget at="recipe.write" shape="row">
            <ListRow
              divider
              icon="pencil-outline"
              title={t('start.write.title')}
              description={t('start.write.hint')}
              disabled={busy}
              onPress={onWrite}
              testID="add-recipe"
            />
          </GuideTarget>
        </CardGroup>
      )}
      <CardGroup title={translating ? t('target.source') : t('start.haveTitle')}>
        {offered(SOURCE_METHODS).map((key, index) => method(key, index > 0))}
        {target.kind === 'recipe' && !aiPaused ? (
          <ListRow
            divider
            icon="layers-outline"
            title={t('batch.entry')}
            description={t('batch.entryHint')}
            disabled={busy}
            onPress={onSeveral}
            testID="start-batch"
          />
        ) : null}
        {translating ? (
          <ListRow
            divider
            icon="pencil-outline"
            title={t('target.byHand')}
            description={t('target.byHandHint')}
            disabled={busy}
            onPress={onWrite}
            testID="start-translate"
          />
        ) : aiPaused ? null : (
          <ListRow
            divider
            icon="camera-iris"
            title={t('recognize.entry')}
            description={t('recognize.entryHint')}
            disabled={busy}
            onPress={onRecognize}
            testID="start-recognize"
          />
        )}
      </CardGroup>
    </FormScroll>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: 20, paddingBottom: spacing.xl * 2 },
  name: { padding: spacing.md, gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  open: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: spacing.sm },
});

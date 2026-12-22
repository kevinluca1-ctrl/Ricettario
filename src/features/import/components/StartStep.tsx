import { type ReactNode, useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useCatalogQuery, useDbQuery } from '@/db/DatabaseProvider';
import { listArchiveDishes, listDishes } from '@/db/repositories/dishes';
import { GuideTarget } from '@/features/guide/GuideTarget';
import { archiveCandidates, dishCandidates } from '@/features/suggestions/candidates';
import { matchDishes, normalizeName } from '@/features/suggestions/match';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { CardGroup, Chip, ListRow, StableTextInput } from '@/ui';

/** The ways to a new recipe that open below their line on the start screen. */
const DISH_METHODS = ['draft', 'find'] as const;
const SOURCE_METHODS = ['dictate', 'link', 'files', 'apps'] as const;
export type StartMethod = (typeof DISH_METHODS)[number] | (typeof SOURCE_METHODS)[number];

const DISH_CHIPS = 4;
/** A match this good means "that is the dish" (starts with the typed text). */
const SAME_DISH = 80;

type Props = {
  name: string;
  onNameChange: (name: string) => void;
  open: StartMethod | null;
  onOpen: (method: StartMethod | null) => void;
  /** Something is being read or written: the choice stays as it is. */
  busy: boolean;
  onWrite: () => void;
  onRecognize: () => void;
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
  name,
  onNameChange,
  open,
  onOpen,
  busy,
  onWrite,
  onRecognize,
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
  const own = matchDishes(name, mine, 1).find((match) => match.score >= SAME_DISH);

  const method = (key: StartMethod, divider: boolean) => (
    <View key={key}>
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
      {open === key ? <View style={styles.open}>{children}</View> : null}
    </View>
  );

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <CardGroup title={t('start.dishTitle')}>
        <View style={styles.name}>
          <StableTextInput
            label={t('start.name')}
            value={name}
            onChangeText={onNameChange}
            disabled={busy}
            testID="start-name"
          />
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
        {DISH_METHODS.map((key) => method(key, true))}
        <GuideTarget chapter="recipe" step="write" inside>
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
      <CardGroup title={t('start.haveTitle')}>
        {SOURCE_METHODS.map((key, index) => method(key, index > 0))}
        <ListRow
          divider
          icon="camera-iris"
          title={t('recognize.entry')}
          description={t('recognize.entryHint')}
          disabled={busy}
          onPress={onRecognize}
          testID="start-recognize"
        />
      </CardGroup>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: 20, paddingBottom: spacing.xl * 2 },
  name: { padding: spacing.md, gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  open: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: spacing.sm },
});

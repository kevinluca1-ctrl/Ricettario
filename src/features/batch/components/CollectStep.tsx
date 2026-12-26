import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, HelperText, IconButton, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import { keepCollected } from '@/db/repositories/batch';
import { getDraft, removeDraft, type DraftRow } from '@/db/repositories/drafts';
import { useAiAccess } from '@/features/account/useAiAccess';
import { tellDrafts } from '@/features/drafts/draftEvents';
import { MAX_FILES } from '@/features/import/ai/extract';
import { AiHint } from '@/features/import/components/AiHint';
import { PageStrip } from '@/features/import/components/PageStrip';
import { usePhotoPicker } from '@/features/photos/usePhotoPicker';
import { newId } from '@/lib/id';
import { deletePhotoFiles, type StoredPhoto } from '@/lib/photoFiles';
import { spacing } from '@/theme';
import { BottomBar, Card, FormScroll, ListRow } from '@/ui';

import { collectedPayload, workOf } from '../batch';
import { hostOf, useRecipeWords } from '../words';
import { LinksCard } from './LinksCard';

type Props = {
  /** The recipes collected so far. */
  rows: readonly DraftRow[];
  /** Most that may be collected now. */
  room: number;
  /** Earlier ones that are read or being read. */
  others: number;
  onRead: () => void;
  onShowOthers: () => void;
};

/**
 * Photographing recipes one after the other: the pages of one, then "Next recipe". The user says
 * where a recipe ends, because two recipes glued together are hard to notice later.
 */
export function CollectStep({ rows, room, others, onRead, onShowOthers }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const db = useDb();
  const mutate = useDbMutation();
  const { blocked } = useAiAccess();
  const words = useRecipeWords();
  const recipes = rows.map(({ id, payload }) => ({ id, ...workOf(payload) }));
  /** The recipe photos go to; one that has none yet is not written down. */
  const [openId, setOpenId] = useState(
    () => recipes.findLast(({ pages }) => pages.length > 0)?.id ?? newId(),
  );
  const target = useRef(openId);
  const open = (id: string) => {
    target.current = id;
    setOpenId(id);
    setTooMany(false);
  };
  const [tooMany, setTooMany] = useState(false);

  const pagesNow = (id: string) => workOf(getDraft(db, id)?.payload ?? '').pages;
  const keepPages = (id: string, pages: StoredPhoto[]) =>
    mutate((base) => {
      if (pages.length === 0) removeDraft(base, id);
      else keepCollected(base, { id, payload: collectedPayload({ pages, link: '' }) });
    });
  const addPages = (stored: readonly StoredPhoto[]) => {
    const id = target.current;
    const pages = [...pagesNow(id), ...stored];
    deletePhotoFiles(pages.slice(MAX_FILES).map((page) => page.path));
    setTooMany(pages.length > MAX_FILES);
    keepPages(id, pages.slice(0, MAX_FILES));
  };
  const pages = recipes.find(({ id }) => id === openId)?.pages ?? [];
  const picker = usePhotoPicker(addPages, { limit: Math.max(1, MAX_FILES - pages.length) });
  /** The next recipe comes the same way as the last one. */
  const again = useRef(picker.fromCamera);
  const take = (from: 'fromCamera' | 'fromGallery') => {
    again.current = picker[from];
    void picker[from]();
  };

  const removePage = (index: number) => {
    const page = pages[index];
    if (!page) return;
    keepPages(
      openId,
      pages.filter((other) => other !== page),
    );
    deletePhotoFiles([page.path]);
  };
  const movePage = (index: number) => {
    const next = [...pages];
    next.splice(index - 1, 0, ...next.splice(index, 1));
    keepPages(openId, next);
  };

  const isNew = !recipes.some(({ id }) => id === openId);
  const full = recipes.length >= room;
  const busy = picker.importing > 0;
  const shown = isNew && !full ? [...recipes, { id: openId, pages: [], link: '' }] : recipes;
  const needsAi = blocked !== null && recipes.some((recipe) => recipe.pages.length > 0);

  return (
    <>
      <FormScroll contentContainerStyle={styles.content}>
        <Text variant="bodyMedium">{t('batch.intro')}</Text>
        {others > 0 ? (
          <Card>
            <ListRow
              icon="playlist-check"
              title={t('batch.list.title', { count: others })}
              onPress={onShowOthers}
              testID="batch-show-list"
            />
          </Card>
        ) : null}
        {shown.map((recipe, index) => {
          const name = t('batch.recipe', { number: index + 1 });
          const inside = recipe.link
            ? hostOf(recipe.link)
            : recipe.pages.length > 0
              ? words.pages(recipe.pages.length)
              : null;
          const isOpen = recipe.id === openId;
          return (
            <Card
              key={recipe.id}
              style={isOpen ? { borderColor: theme.colors.primary, borderWidth: 2 } : undefined}
              testID={`batch-recipe-${index}`}
            >
              <View style={styles.head}>
                <View style={styles.grow}>
                  <ListRow
                    icon={recipe.link ? 'link-variant' : 'image-multiple-outline'}
                    title={inside ? t('batch.line', { name, inside }) : name}
                    plain
                    onPress={isOpen || recipe.link ? undefined : () => open(recipe.id)}
                    testID={`batch-open-${index}`}
                  />
                </View>
                {inside ? (
                  <IconButton
                    icon="close"
                    size={20}
                    style={styles.remove}
                    disabled={busy}
                    accessibilityLabel={t('batch.remove', { name })}
                    onPress={() => tellDrafts({ type: 'discard', id: recipe.id })}
                    testID={`batch-remove-${index}`}
                  />
                ) : null}
              </View>
              {recipe.pages.length > 0 ? (
                <View style={styles.pages}>
                  <PageStrip
                    pages={recipe.pages}
                    disabled={busy}
                    id="batch-page"
                    {...(isOpen ? { onRemove: removePage, onMoveEarlier: movePage } : {})}
                  />
                </View>
              ) : null}
              {isOpen ? (
                <View style={styles.sources}>
                  <Button
                    mode={recipe.pages.length > 0 ? 'outlined' : 'contained'}
                    icon="camera-outline"
                    loading={busy}
                    disabled={busy || pages.length >= MAX_FILES}
                    onPress={() => take('fromCamera')}
                    testID="batch-camera"
                  >
                    {recipe.pages.length > 0 ? t('import.files.nextPage') : t('batch.firstPage')}
                  </Button>
                  <Button
                    mode="outlined"
                    icon="image-multiple-outline"
                    disabled={busy || pages.length >= MAX_FILES}
                    onPress={() => take('fromGallery')}
                    testID="batch-gallery"
                  >
                    {t('photos.gallery')}
                  </Button>
                  {tooMany ? (
                    <HelperText type="error" padding="none" testID="batch-too-many-pages">
                      {t('import.files.errors.too_many', { count: MAX_FILES })}
                    </HelperText>
                  ) : null}
                  {picker.error ? (
                    <HelperText type="error" padding="none">
                      {t(`photos.${picker.error}`)}
                    </HelperText>
                  ) : null}
                </View>
              ) : null}
            </Card>
          );
        })}
        {full ? (
          <Text variant="bodyMedium" testID="batch-full">
            {t('batch.full')}
          </Text>
        ) : isNew ? null : (
          <Button
            mode="contained-tonal"
            icon="plus"
            disabled={busy}
            onPress={() => {
              open(newId());
              void again.current();
            }}
            testID="batch-next"
          >
            {t('batch.next')}
          </Button>
        )}
        <LinksCard room={room - recipes.length} />
        {needsAi ? <AiHint blocked={blocked} testID="batch-sign-in" /> : null}
      </FormScroll>
      {recipes.length > 0 && !needsAi ? (
        <BottomBar>
          <Button
            mode="contained"
            icon="creation-outline"
            style={styles.grow}
            disabled={busy}
            onPress={onRead}
            testID="batch-read"
          >
            {t('batch.read', { count: recipes.length })}
          </Button>
        </BottomBar>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  head: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
  remove: { margin: 0, width: 48, height: 48 },
  pages: { paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  sources: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: spacing.sm },
});

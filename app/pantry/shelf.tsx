import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Button,
  HelperText,
  Icon,
  Text,
  TouchableRipple,
  useTheme,
} from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useCatalogQuery, useDb, useDbQuery } from '@/db/DatabaseProvider';
import { listIngredients } from '@/db/repositories/ingredients';
import { listInventory } from '@/db/repositories/pantry';
import { saveShelf } from '@/db/repositories/shelf';
import { foodResolver } from '@/db/repositories/spellings';
import { STORAGE_LOCATIONS, type StorageLocation } from '@/db/schema/types';
import { useAccount } from '@/features/account/useAccount';
import { readInventoryWithAi, type AiError } from '@/features/import/ai/aiClient';
import type { Confidence } from '@/features/import/ai/inventory';
import { scanToFile } from '@/features/import/filePrep';
import { usePhotoPicker } from '@/features/photos/usePhotoPicker';
import { formatAmount } from '@/features/recipes/format';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { ShelfRowDialog } from '@/features/shelf/components/ShelfRowDialog';
import { buildShelfRows, findExisting, type ShelfRow } from '@/features/shelf/shelf';
import { LeaveQuestion } from '@/features/pantry/components/LeaveQuestion';
import { useLanguage } from '@/i18n/LanguageProvider';
import { deletePhotoFiles } from '@/lib/photoFiles';
import { radius, spacing } from '@/theme';
import { Check, BottomBar, Card, Chip, EmptyState } from '@/ui';

const CONFIDENCE_ICON: Record<Confidence, string> = {
  high: 'check-circle-outline',
  medium: 'circle-half-full',
  low: 'help-circle-outline',
};

/** Photo of the fridge or a cupboard: the AI lists what it sees, the user confirms each food. */
export default function ShelfScreen() {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const db = useDb();
  const { language } = useLanguage();
  const { email } = useAccount();
  const { unitLabel } = useRecipeFormat();
  const foods = useCatalogQuery('ingredients', listIngredients);
  const resolve = useCatalogQuery('foodResolver', foodResolver);
  const inventory = useDbQuery(listInventory);
  const stock = inventory.filter((item) => item.kind === 'food');
  const [place, setPlace] = useState<StorageLocation>('fridge');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AiError | null>(null);
  const [rows, setRows] = useState<ShelfRow[] | null>(null);
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const muted = { color: theme.colors.onSurfaceVariant };

  const read = async (paths: string[]) => {
    if (paths.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const images: { mediaType: 'image/jpeg'; data: string }[] = [];
      for (const path of paths.slice(0, 3)) {
        const file = await scanToFile(path);
        if (file.kind === 'image') images.push({ mediaType: 'image/jpeg', data: file.data });
      }
      const answer = await readInventoryWithAi({ images, place, uiLanguage: language });
      if (!answer.ok) setError(answer.error);
      else if (answer.data.items.length === 0) setError('ai_nothing_seen');
      else setRows(buildShelfRows(answer.data, resolve, place, stock));
    } catch {
      setError('ai_offline');
    } finally {
      deletePhotoFiles(paths);
      setBusy(false);
    }
  };
  const picker = usePhotoPicker((stored) => void read(stored.map((photo) => photo.path)));

  const update = (next: ShelfRow) =>
    setRows((current) => current?.map((row) => (row.key === next.key ? next : row)) ?? null);
  const kept = rows?.filter((row) => row.include) ?? [];
  const editingRow = rows?.find((row) => row.key === editing);
  const amount = (quantity: number, unit: string | null) =>
    `${formatAmount(quantity, unit, language)} ${unitLabel(unit ?? 'pc', quantity)}`;
  const noted = (row: ShelfRow) => {
    const item = stock.find((candidate) => candidate.id === row.existingId);
    if (!item) return null;
    return item.quantity === null
      ? t('shelf.noted')
      : t('shelf.notedAmount', {
          amount: amount(item.quantity, item.unit),
        });
  };

  const save = () => {
    saveShelf(db, kept);
    setSaved(true);
  };

  // Leaves in an effect, so the question about unsaved lines is off by then.
  useEffect(() => {
    if (saved) router.back();
  }, [saved]);

  const line = (row: ShelfRow, index: number) => (
    <TouchableRipple
      key={row.key}
      onPress={() => setEditing(row.key)}
      accessibilityRole="button"
      testID={`shelf-row-${row.key}`}
    >
      <View
        style={[
          styles.line,
          index > 0 && styles.divider,
          { borderTopColor: theme.colors.outlineVariant },
        ]}
      >
        <Check
          label={row.name}
          checked={row.include}
          onPress={() => update({ ...row, include: !row.include })}
          testID={`shelf-include-${row.key}`}
        />
        <View style={styles.lineText}>
          <Text variant="titleMedium" numberOfLines={2}>
            {row.name}
          </Text>
          <Text variant="bodySmall" style={muted}>
            {[t(`locations.${row.location}`), noted(row)].filter(Boolean).join(' · ')}
          </Text>
          <View style={styles.badge} testID={`shelf-confidence-${row.key}`}>
            <Icon
              source={CONFIDENCE_ICON[row.confidence]}
              size={14}
              color={theme.colors.onSurfaceVariant}
            />
            <Text variant="labelSmall" style={muted}>
              {t(`shelf.confidence.${row.confidence}`)}
            </Text>
          </View>
        </View>
        <Text variant="titleSmall">
          {row.quantity === null ? t('shelf.noAmount') : amount(row.quantity, row.unit)}
        </Text>
      </View>
    </TouchableRipple>
  );

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: t('shelf.title') }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {busy ? (
          <View style={styles.busy} testID="shelf-busy">
            <ActivityIndicator />
            <Text style={muted}>{t('shelf.working')}</Text>
          </View>
        ) : null}

        {!rows && !busy ? (
          <EmptyState icon="fridge-outline" title={t('shelf.intro')} body={t('shelf.body')}>
            <View style={styles.places}>
              {STORAGE_LOCATIONS.map((option) => (
                <Chip
                  key={option}
                  selected={place === option}
                  onPress={() => setPlace(option)}
                  testID={`shelf-place-${option}`}
                >
                  {t(`locations.${option}`)}
                </Chip>
              ))}
            </View>
            {email === null ? (
              <HelperText type="info" testID="shelf-sign-in">
                {t('shelf.signIn')}
              </HelperText>
            ) : null}
            <Button
              mode="contained"
              icon="camera-outline"
              disabled={email === null}
              onPress={() => void picker.fromCamera()}
              testID="shelf-camera"
            >
              {t('receipt.camera')}
            </Button>
            <Button
              mode="outlined"
              icon="image-multiple-outline"
              disabled={email === null}
              onPress={() => void picker.fromGallery()}
              testID="shelf-gallery"
            >
              {t('receipt.gallery')}
            </Button>
          </EmptyState>
        ) : null}
        {error ? (
          <HelperText type="error" testID="shelf-error">
            {t(`import.errors.${error}`, { ns: 'recipes' })}
          </HelperText>
        ) : null}
        {picker.error ? (
          <HelperText type="error">{t(`photos.${picker.error}`, { ns: 'recipes' })}</HelperText>
        ) : null}

        {rows && !busy ? (
          <View style={styles.review} testID="shelf-review">
            <View>
              <Text variant="titleMedium">{t('shelf.found', { count: rows.length })}</Text>
              <Text variant="bodySmall" style={muted}>
                {t('shelf.hint')}
              </Text>
            </View>
            <Card>{rows.map(line)}</Card>
            <Button
              icon="camera-retake-outline"
              onPress={() => {
                setRows(null);
                setError(null);
              }}
              testID="shelf-again"
            >
              {t('shelf.again')}
            </Button>
          </View>
        ) : null}
      </ScrollView>
      {rows && !busy ? (
        <BottomBar>
          <Button
            mode="contained"
            icon="check"
            style={styles.save}
            contentStyle={styles.saveContent}
            disabled={kept.length === 0}
            onPress={save}
            testID="shelf-save"
          >
            {t('shelf.save', { count: kept.length })}
          </Button>
        </BottomBar>
      ) : null}
      <LeaveQuestion active={rows !== null && !saved} />
      {editingRow ? (
        <ShelfRowDialog
          key={editingRow.key}
          row={editingRow}
          foods={foods}
          resolve={resolve}
          onCancel={() => setEditing(null)}
          onApply={(next) => {
            update({ ...next, existingId: findExisting(next, stock) });
            setEditing(null);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  review: { gap: 12 },
  busy: { alignItems: 'center', gap: spacing.md, padding: spacing.xl },
  places: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 12, paddingLeft: 4 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  lineText: { flex: 1, gap: 2 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radius.sm },
  save: { flex: 1 },
  saveContent: { minHeight: 48 },
});

import { Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Chip, HelperText, Surface, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';
import { useCatalogQuery, useDb, useDbQuery } from '@/db/DatabaseProvider';
import { listIngredients } from '@/db/repositories/ingredients';
import { addStore, listStores } from '@/db/repositories/prices';
import { importReceipt } from '@/db/repositories/receipts';
import { useAccount } from '@/features/account/useAccount';
import { guessIngredient } from '@/features/barcode/resolve';
import { readReceiptWithAi, type AiError } from '@/features/import/ai/aiClient';
import type { Receipt } from '@/features/import/ai/receipt';
import { scanToFile } from '@/features/import/filePrep';
import { HouseholdPrompt } from '@/features/pantry/components/HouseholdPrompt';
import { NO_STORE, StorePicker, type StoreChoice } from '@/features/pantry/components/StorePicker';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import {
  buildRows,
  checkTotal,
  matchStore,
  needsHouseholdQuestion,
  packPriceCents,
  type ReceiptRow,
  type RowKind,
} from '@/features/receipt/receipt';
import { usePhotoPicker } from '@/features/photos/usePhotoPicker';
import { formatMoney } from '@/features/prices/prices';
import { fold } from '@/features/search/text';
import { useLanguage } from '@/i18n/LanguageProvider';
import { deletePhotoFiles } from '@/lib/photoFiles';
import { spacing } from '@/theme';

const KINDS: readonly { kind: RowKind; key: 'foodKind' | 'householdKind' | 'ignoreKind' }[] = [
  { kind: 'food', key: 'foodKind' },
  { kind: 'household', key: 'householdKind' },
  { kind: 'ignore', key: 'ignoreKind' },
];

/**
 * Import a shop receipt: the AI copies the lines, the user checks them and chooses the shop,
 * then food (and household items, when tracked) arrive in the stock with their prices.
 */
export default function ReceiptScreen() {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const db = useDb();
  const { language } = useLanguage();
  const { email } = useAccount();
  const { householdItems, setPreference } = usePreferences();
  const known = useCatalogQuery('ingredients', listIngredients);
  const stores = useDbQuery(listStores);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AiError | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [rows, setRows] = useState<ReceiptRow[]>([]);
  const [store, setStore] = useState<StoreChoice>(NO_STORE);
  const [asking, setAsking] = useState(false);
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const muted = { color: theme.colors.onSurfaceVariant };

  const read = async (paths: string[]) => {
    if (paths.length === 0) return;
    setBusy(true);
    setError(null);
    setReceipt(null);
    setSavedCount(null);
    try {
      const images: { mediaType: 'image/jpeg'; data: string }[] = [];
      for (const path of paths.slice(0, 3)) {
        const file = await scanToFile(path);
        if (file.kind === 'image') images.push({ mediaType: 'image/jpeg', data: file.data });
      }
      const answer = await readReceiptWithAi({ images, uiLanguage: language });
      if (!answer.ok) {
        setError(answer.error);
        return;
      }
      const built = buildRows(
        answer.data,
        (name) => guessIngredient(known, { name, categories: [] }),
        householdItems,
      );
      setReceipt(answer.data);
      setRows(built);
      const matched = matchStore(answer.data.store, stores, fold);
      setStore(matched ? { storeId: matched.id, newName: null } : NO_STORE);
      if (needsHouseholdQuestion(built, householdItems)) setAsking(true);
    } catch {
      setError('ai_offline');
    } finally {
      deletePhotoFiles(paths);
      setBusy(false);
    }
  };

  const picker = usePhotoPicker((stored) => void read(stored.map((photo) => photo.path)));

  const answerHousehold = (track: boolean, remember: boolean) => {
    setAsking(false);
    if (track) {
      setPreference('householdItems', 'on');
      setRows((current) =>
        current.map((row) =>
          row.sourceKind === 'household' && row.kind === 'household'
            ? { ...row, include: true }
            : row,
        ),
      );
    } else if (remember) {
      setPreference('householdItems', 'off');
    }
  };

  const update = (key: string, change: Partial<ReceiptRow>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change } : row)));

  const setKind = (row: ReceiptRow, kind: RowKind) =>
    update(row.key, {
      kind,
      include: kind !== 'ignore',
      ingredientId:
        kind === 'food'
          ? (row.ingredientId ?? guessIngredient(known, { name: row.name, categories: [] }))
          : null,
    });

  const kept = rows.filter((row) => row.include && row.kind !== 'ignore');
  const check = useMemo(() => (receipt ? checkTotal(receipt) : null), [receipt]);
  const euro = !receipt?.currency || receipt.currency.toUpperCase() === 'EUR';
  const money = (cents: number) => formatMoney(cents / 100, language);

  const save = () => {
    let storeId = store.storeId;
    if (!storeId && store.newName) storeId = addStore(db, store.newName);
    const result = importReceipt(db, rows, { storeId, withPrices: euro });
    setSavedCount(result.stocked + result.household);
    setReceipt(null);
    setRows([]);
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: t('receipt.title') }} />
      <Text variant="bodyMedium" style={muted}>
        {t('receipt.body')}
      </Text>
      {email === null ? (
        <HelperText type="info" testID="receipt-sign-in">
          {t('receipt.signIn')}
        </HelperText>
      ) : null}
      <View style={styles.row}>
        <Button
          mode="contained"
          icon="camera-outline"
          disabled={busy || email === null}
          onPress={() => void picker.fromCamera()}
          testID="receipt-camera"
        >
          {t('receipt.camera')}
        </Button>
        <Button
          mode="outlined"
          icon="image-multiple-outline"
          disabled={busy || email === null}
          onPress={() => void picker.fromGallery()}
          testID="receipt-gallery"
        >
          {t('receipt.gallery')}
        </Button>
      </View>
      {busy ? (
        <Text style={muted} testID="receipt-busy">
          {t('receipt.working')}
        </Text>
      ) : null}
      {error ? (
        <HelperText type="error" testID="receipt-error">
          {t(`import.errors.${error}`, { ns: 'recipes' })}
        </HelperText>
      ) : null}
      {picker.error ? (
        <HelperText type="error">{t(`photos.${picker.error}`, { ns: 'recipes' })}</HelperText>
      ) : null}
      {savedCount !== null ? (
        <Card mode="contained" testID="receipt-saved">
          <Card.Content>
            <Text variant="titleMedium">{t('receipt.saved', { count: savedCount })}</Text>
          </Card.Content>
        </Card>
      ) : null}

      {receipt ? (
        <View style={styles.review} testID="receipt-review">
          <Text variant="titleMedium">{t('receipt.shop')}</Text>
          <StorePicker stores={stores} value={store} onChange={setStore} testID="receipt-store" />
          {receipt.date ? (
            <Text variant="bodySmall" style={muted}>
              {t('receipt.date')}: {receipt.date}
              {receipt.total !== null
                ? ` · ${t('receipt.total', { value: money(Math.round(receipt.total * 100)) })}`
                : ''}
            </Text>
          ) : null}
          {check ? (
            <HelperText type={check.matches ? 'info' : 'error'} visible testID="receipt-check">
              {check.matches
                ? t('receipt.totalOk')
                : check.unreadable > 0
                  ? t('receipt.unreadable', { count: check.unreadable })
                  : t('receipt.totalOff', {
                      sum: money(check.sumCents),
                      total: money(check.totalCents),
                    })}
            </HelperText>
          ) : null}
          {!euro ? (
            <HelperText type="info" visible testID="receipt-currency">
              {t('receipt.currency')}
            </HelperText>
          ) : null}
          {rows.map((row) => (
            <Surface
              key={row.key}
              style={[styles.line, !row.include && styles.off]}
              elevation={1}
              testID={`receipt-row-${row.key}`}
            >
              <Text variant="bodySmall" style={muted} numberOfLines={1}>
                {t('receipt.printed', { text: row.text })}
              </Text>
              <StableTextInput
                mode="outlined"
                dense
                label={t('receipt.nameLabel')}
                value={row.name}
                onChangeText={(name) => update(row.key, { name })}
                testID={`receipt-name-${row.key}`}
              />
              <View style={styles.row}>
                {KINDS.map(({ kind, key }) => (
                  <Chip
                    key={kind}
                    selected={row.kind === kind}
                    onPress={() => setKind(row, kind)}
                    testID={`receipt-kind-${row.key}-${kind}`}
                  >
                    {t(`receipt.${key}`)}
                  </Chip>
                ))}
              </View>
              {row.sourceKind === 'durable' && row.kind === 'ignore' ? (
                <Text variant="bodySmall" style={muted}>
                  {t('receipt.durableHint')}
                </Text>
              ) : null}
              {row.lineCents !== null ? (
                <Text variant="bodyMedium" testID={`receipt-price-${row.key}`}>
                  {row.count > 1
                    ? `${row.count} x ${money(packPriceCents(row) ?? 0)} = ${money(row.lineCents)}`
                    : money(row.lineCents)}
                </Text>
              ) : null}
            </Surface>
          ))}
          <Button
            mode="contained"
            icon="check"
            disabled={kept.length === 0}
            onPress={save}
            testID="receipt-save"
          >
            {t('receipt.save', { count: kept.length })}
          </Button>
        </View>
      ) : null}
      <HouseholdPrompt visible={asking} onAnswer={answerHousehold} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  review: { gap: spacing.sm },
  line: { padding: spacing.md, borderRadius: 12, gap: spacing.xs },
  off: { opacity: 0.55 },
});

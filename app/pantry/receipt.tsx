import { Stack } from 'expo-router';
import { useMemo, useState } from 'react';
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
import { usualPlace } from '@/db/repositories/pantry';
import { addStore, listStores } from '@/db/repositories/prices';
import { importReceipt } from '@/db/repositories/receipts';
import { foodResolver } from '@/db/repositories/spellings';
import { useAccount } from '@/features/account/useAccount';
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
  type ReceiptRow,
} from '@/features/receipt/receipt';
import { ReceiptLineDialog } from '@/features/receipt/components/ReceiptLineDialog';
import { formatAmount } from '@/features/recipes/format';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { usePhotoPicker } from '@/features/photos/usePhotoPicker';
import { formatMoney } from '@/features/prices/prices';
import { fold } from '@/features/search/text';
import { LeaveQuestion } from '@/features/pantry/components/LeaveQuestion';
import { useLanguage } from '@/i18n/LanguageProvider';
import { deletePhotoFiles } from '@/lib/photoFiles';
import { radius, spacing } from '@/theme';
import { usePlaces } from '@/features/pantry/usePlaces';
import { Check, BottomBar, Card, EmptyState } from '@/ui';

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
  const resolve = useCatalogQuery('foodResolver', foodResolver);
  const stores = useDbQuery(listStores);
  const { unitLabel } = useRecipeFormat();
  const [editing, setEditing] = useState<string | null>(null);
  const [showLeftOut, setShowLeftOut] = useState(false);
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
      const categoryOf = new Map(known.map((food) => [food.id, food.category]));
      const built = buildRows(answer.data, resolve, householdItems, (foodId, name) =>
        usualPlace(foodId ? (categoryOf.get(foodId) ?? null) : null, name),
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

  const kept = rows.filter((row) => row.include && row.kind !== 'ignore');
  const leftOut = rows.filter((row) => !kept.includes(row));
  const check = useMemo(() => (receipt ? checkTotal(rows, receipt.total) : null), [receipt, rows]);
  const editingRow = rows.find((row) => row.key === editing);
  const keptCents = kept.reduce((sum, row) => sum + (row.lineCents ?? 0), 0);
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

  const places = usePlaces();
  const setIncluded = (row: ReceiptRow, include: boolean) => {
    // Something the reader set aside needs to be told what it is first.
    if (include && row.kind === 'ignore') {
      setEditing(row.key);
      return;
    }
    setRows((current) =>
      current.map((item) => (item.key === row.key ? { ...item, include } : item)),
    );
  };

  const lineDetails = (row: ReceiptRow) =>
    [
      row.packQuantity !== null && row.unit
        ? `${row.count > 1 ? `${formatAmount(row.count, null, language)} × ` : ''}${formatAmount(row.packQuantity, row.unit, language)} ${unitLabel(row.unit, row.packQuantity)}`
        : row.count !== 1
          ? `${formatAmount(row.count, null, language)} ×`
          : null,
      row.kind === 'food'
        ? places.textFor(row)
        : row.kind === 'household'
          ? t('receipt.householdKind')
          : row.sourceKind === 'durable'
            ? t('receipt.durableHint')
            : null,
    ]
      .filter(Boolean)
      .join(' · ');

  const line = (row: ReceiptRow, index: number) => (
    <TouchableRipple
      key={row.key}
      onPress={() => setEditing(row.key)}
      accessibilityRole="button"
      testID={`receipt-row-${row.key}`}
    >
      <View
        style={[
          styles.line,
          index > 0 && styles.divider,
          { borderTopColor: theme.colors.outlineVariant },
        ]}
      >
        <Check
          label={row.name || row.text}
          checked={kept.includes(row)}
          onPress={() => setIncluded(row, !kept.includes(row))}
          testID={`receipt-include-${row.key}`}
        />
        <View style={styles.lineText}>
          <Text variant="titleMedium" numberOfLines={2}>
            {row.name || row.text}
          </Text>
          {lineDetails(row) ? (
            <Text variant="bodySmall" style={muted}>
              {lineDetails(row)}
            </Text>
          ) : null}
        </View>
        <Text
          variant="titleSmall"
          style={row.lineCents === null ? { color: theme.colors.error } : undefined}
          testID={`receipt-price-${row.key}`}
        >
          {row.lineCents === null ? t('receipt.noPrice') : money(row.lineCents)}
        </Text>
      </View>
    </TouchableRipple>
  );

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: t('receipt.title') }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {savedCount !== null ? (
          <Card style={styles.saved} testID="receipt-saved">
            <Icon source="check-circle-outline" size={24} color={theme.colors.primary} />
            <Text variant="titleMedium" style={styles.lineText}>
              {t('receipt.saved', { count: savedCount })}
            </Text>
          </Card>
        ) : null}

        {busy ? (
          <View style={styles.busy} testID="receipt-busy">
            <ActivityIndicator />
            <Text style={muted}>{t('receipt.working')}</Text>
          </View>
        ) : null}

        {!receipt && !busy ? (
          <EmptyState
            icon="receipt-text-outline"
            title={t('receipt.intro')}
            body={t('receipt.body')}
          >
            {email === null ? (
              <HelperText type="info" testID="receipt-sign-in">
                {t('receipt.signIn')}
              </HelperText>
            ) : null}
            <Button
              mode="contained"
              icon="camera-outline"
              disabled={email === null}
              onPress={() => void picker.fromCamera()}
              testID="receipt-camera"
            >
              {t('receipt.camera')}
            </Button>
            <Button
              mode="outlined"
              icon="image-multiple-outline"
              disabled={email === null}
              onPress={() => void picker.fromGallery()}
              testID="receipt-gallery"
            >
              {t('receipt.gallery')}
            </Button>
          </EmptyState>
        ) : null}
        {error ? (
          <HelperText type="error" testID="receipt-error">
            {t(`import.errors.${error}`, { ns: 'recipes' })}
          </HelperText>
        ) : null}
        {picker.error ? (
          <HelperText type="error">{t(`photos.${picker.error}`, { ns: 'recipes' })}</HelperText>
        ) : null}

        {receipt ? (
          <View style={styles.review} testID="receipt-review">
            <Text variant="titleMedium">{t('receipt.shop')}</Text>
            <StorePicker stores={stores} value={store} onChange={setStore} testID="receipt-store" />
            {receipt.date || receipt.total !== null ? (
              <Text variant="bodyMedium" style={muted}>
                {[
                  receipt.date,
                  receipt.total !== null
                    ? t('receipt.total', { value: money(Math.round(receipt.total * 100)) })
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            ) : null}
            {check ? (
              <View
                style={[
                  styles.check,
                  {
                    backgroundColor: check.matches
                      ? theme.colors.secondaryContainer
                      : theme.colors.tertiaryContainer,
                  },
                ]}
                testID="receipt-check"
              >
                <Icon
                  source={check.matches ? 'check' : 'alert-outline'}
                  size={18}
                  color={
                    check.matches
                      ? theme.colors.onSecondaryContainer
                      : theme.colors.onTertiaryContainer
                  }
                />
                <Text
                  variant="bodyMedium"
                  style={[
                    styles.lineText,
                    {
                      color: check.matches
                        ? theme.colors.onSecondaryContainer
                        : theme.colors.onTertiaryContainer,
                    },
                  ]}
                >
                  {check.matches
                    ? t('receipt.totalOk')
                    : check.unreadable > 0
                      ? t('receipt.unreadable', { count: check.unreadable })
                      : t('receipt.totalOff', {
                          sum: money(check.sumCents),
                          total: money(check.totalCents),
                        })}
                </Text>
              </View>
            ) : null}
            {!euro ? (
              <HelperText type="info" visible testID="receipt-currency">
                {t('receipt.currency')}
              </HelperText>
            ) : null}

            <View style={styles.sectionHead}>
              <Text variant="titleMedium">{t('receipt.items', { count: kept.length })}</Text>
              <Text variant="bodySmall" style={muted}>
                {t('receipt.tapHint')}
              </Text>
            </View>
            {kept.length > 0 ? (
              <Card>{kept.map(line)}</Card>
            ) : (
              <Text style={muted}>{t('receipt.noRows')}</Text>
            )}

            {leftOut.length > 0 ? (
              <Card quiet>
                <TouchableRipple
                  onPress={() => setShowLeftOut((open) => !open)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showLeftOut }}
                  testID="receipt-left-out"
                >
                  <View style={styles.leftOutHead}>
                    <View style={styles.lineText}>
                      <Text variant="titleSmall">
                        {t('receipt.leftOut', { count: leftOut.length })}
                      </Text>
                      <Text variant="bodySmall" style={muted}>
                        {t('receipt.leftOutHint')}
                      </Text>
                    </View>
                    <Icon
                      source={showLeftOut ? 'chevron-up' : 'chevron-down'}
                      size={22}
                      color={theme.colors.onSurfaceVariant}
                    />
                  </View>
                </TouchableRipple>
                {showLeftOut ? leftOut.map((row) => line(row, 1)) : null}
              </Card>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
      {receipt ? (
        <BottomBar>
          <Button
            mode="contained"
            icon="check"
            style={styles.save}
            contentStyle={styles.saveContent}
            disabled={kept.length === 0}
            onPress={save}
            testID="receipt-save"
          >
            {t('receipt.saveTotal', { count: kept.length, value: money(keptCents) })}
          </Button>
        </BottomBar>
      ) : null}
      {editingRow ? (
        <ReceiptLineDialog
          key={editingRow.key}
          row={editingRow}
          foods={known}
          resolve={resolve}
          onCancel={() => setEditing(null)}
          onApply={(next) => {
            setRows((current) => current.map((row) => (row.key === next.key ? next : row)));
            setEditing(null);
          }}
        />
      ) : null}
      <LeaveQuestion active={receipt !== null} />
      <HouseholdPrompt visible={asking} onAnswer={answerHousehold} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  review: { gap: 12 },
  busy: { alignItems: 'center', gap: spacing.md, padding: spacing.xl },
  saved: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: spacing.md },
  check: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.sm,
    padding: 12,
  },
  sectionHead: { gap: 2, marginTop: spacing.sm },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.xs,
    paddingRight: spacing.md,
    minHeight: 56,
    paddingVertical: 6,
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  lineText: { flex: 1 },
  leftOutHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  save: { flex: 1 },
  saveContent: { minHeight: 48 },
});

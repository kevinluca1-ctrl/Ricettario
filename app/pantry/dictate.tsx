import { router, Stack } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Button,
  HelperText,
  Text,
  TouchableRipple,
  useTheme,
} from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useCatalogQuery, useDb, useDbQuery } from '@/db/DatabaseProvider';
import { listIngredients } from '@/db/repositories/ingredients';
import { foodPlacer } from '@/db/repositories/ownFoods';
import { listStock, usualPlace } from '@/db/repositories/pantry';
import { saveShelf } from '@/db/repositories/shelf';
import { foodResolver } from '@/db/repositories/spellings';
import { useAccount } from '@/features/account/useAccount';
import { dictatedRows, notedAs, type DictatedRow } from '@/features/dictation/stockRows';
import { dictateStockWithAi, type AiError } from '@/features/import/ai/aiClient';
import { MAX_STOCK_TRANSCRIPT } from '@/features/import/ai/dictateStock';
import { SignInHint } from '@/features/import/components/SignInHint';
import { LeaveQuestion } from '@/features/pantry/components/LeaveQuestion';
import { usePlaces } from '@/features/pantry/usePlaces';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { formatAmount } from '@/features/recipes/format';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { ShelfRowDialog } from '@/features/shelf/components/ShelfRowDialog';
import { newPlaceKey, type NewPlace } from '@/features/shelf/shelf';
import { DictationField } from '@/features/speech/DictationField';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { BottomBar, Card, CardGroup, Check } from '@/ui';

/** Standing in front of the pantry: read out what is there, check the list, save. */
export default function DictateStockScreen() {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const db = useDb();
  const { language } = useLanguage();
  const { email } = useAccount();
  const { householdItems, setPreference } = usePreferences();
  const { unitLabel } = useRecipeFormat();
  const foods = useCatalogQuery('ingredients', listIngredients);
  const resolve = useCatalogQuery('foodResolver', foodResolver);
  const stock = useDbQuery(listStock);
  const places = usePlaces();
  const [transcript, setTranscript] = useState('');
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AiError | null>(null);
  const [rows, setRows] = useState<DictatedRow[] | null>(null);
  const [refused, setRefused] = useState<readonly string[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const muted = { color: theme.colors.onSurfaceVariant };
  const missing = { color: theme.colors.tertiary };

  const read = async () => {
    setBusy(true);
    setError(null);
    const text = transcript.trim();
    const known = places.places;
    const keyOf = (place: { id: string }) =>
      `p${known.findIndex((row) => row.id === place.id) + 1}`;
    const answer = await dictateStockWithAi({
      transcript: text,
      places: known.map((place) => ({
        key: keyOf(place),
        name: places.placeName(place).slice(0, 120),
      })),
      uiLanguage: language,
    });
    setBusy(false);
    if (!answer.ok) {
      setError(answer.error);
      return;
    }
    if (answer.data.items.length === 0) {
      setError('ai_nothing_seen');
      return;
    }
    const categories = new Map(foods.map((food) => [food.id, food.category]));
    setRefused([]);
    setRows(
      dictatedRows(answer.data, {
        transcript: text,
        places: known,
        keyOf,
        resolve,
        usualPlace: (id, name) => usualPlace(id ? (categories.get(id) ?? null) : null, name),
        stock,
        today: new Date(),
        householdOn: householdItems === 'on',
      }),
    );
  };

  const newPlaces = useMemo(() => {
    const found = new Map<string, NewPlace>();
    for (const row of rows ?? []) {
      if (row.newPlace) found.set(newPlaceKey(row.newPlace), row.newPlace);
    }
    return [...found];
  }, [rows]);
  const placeLabel = (place: NewPlace) =>
    place.spot
      ? t('homes.placeAt', { place: t(`locations.${place.kind}`), spot: place.spot })
      : t(`locations.${place.kind}`);
  const adds = (place: NewPlace) => !refused.includes(newPlaceKey(place));

  const update = (key: string, change: Partial<DictatedRow>) =>
    setRows(
      (current) => current?.map((row) => (row.key === key ? { ...row, ...change } : row)) ?? null,
    );
  const kept = rows?.filter((row) => row.include) ?? [];
  const editingRow = rows?.find((row) => row.key === editing);
  const amount = (quantity: number, unit: string | null) =>
    `${formatAmount(quantity, unit, language)} ${unitLabel(unit ?? 'pc', quantity)}`;
  const day = (iso: string) => {
    const [year, month, date] = iso.split('-').map(Number);
    return new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(
      new Date(year ?? 0, (month ?? 1) - 1, date ?? 1),
    );
  };
  const noted = (row: DictatedRow) => {
    const item = stock.find((candidate) => candidate.id === row.existingId);
    if (!item) return null;
    return item.quantity === null || row.quantity === null
      ? t('shelf.noted')
      : t('shelf.notedAmount', { amount: amount(item.quantity, item.unit) });
  };

  const save = () => {
    const ownFood = foodPlacer(db, language);
    // A food the list does not have becomes an ingredient of the user's own (ADR-0016).
    const ready = kept.map((row) =>
      row.household || row.ingredientId ? row : { ...row, ingredientId: ownFood(row.name) },
    );
    saveShelf(db, ready, undefined, adds);
    if (kept.some((row) => row.household)) setPreference('householdItems', 'on');
    setSaved(true);
  };

  // Leaves in an effect, so the question about unsaved lines is off by then.
  useEffect(() => {
    if (saved) router.back();
  }, [saved]);

  const line = (row: DictatedRow, index: number) => {
    const place =
      row.newPlace && adds(row.newPlace)
        ? placeLabel(row.newPlace)
        : places.textFor({ location: row.location, placeId: row.placeId });
    return (
      <TouchableRipple
        key={row.key}
        onPress={() => setEditing(row.key)}
        accessibilityRole="button"
        testID={`dictate-row-${row.key}`}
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
            onPress={() => update(row.key, { include: !row.include })}
            testID={`dictate-include-${row.key}`}
          />
          <View style={styles.lineText}>
            <Text variant="titleMedium" numberOfLines={2}>
              {row.name}
            </Text>
            <Text variant="bodySmall" style={row.placeMissing ? missing : muted}>
              {row.placeMissing ? t('dictate.placeMissing', { place }) : place}
            </Text>
            <Text variant="bodySmall" style={row.expiresOn ? muted : missing}>
              {row.expiresOn
                ? t('dictate.until', { date: day(row.expiresOn) })
                : t('dictate.noDate')}
            </Text>
            {noted(row) ? (
              <Text variant="bodySmall" style={muted}>
                {noted(row)}
              </Text>
            ) : null}
            {row.household ? (
              <Text variant="bodySmall" style={muted}>
                {t('dictate.household')}
              </Text>
            ) : null}
            {row.confidence === 'low' ? (
              <Text variant="bodySmall" style={{ color: theme.colors.error }}>
                {t('dictate.notHeard')}
              </Text>
            ) : null}
          </View>
          <Text variant="titleSmall" style={row.quantity === null ? missing : undefined}>
            {row.quantity === null ? t('shelf.noAmount') : amount(row.quantity, row.unit)}
          </Text>
        </View>
      </TouchableRipple>
    );
  };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: t('dictate.title') }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {rows === null ? (
          <>
            <Text variant="bodyLarge">{t('dictate.body')}</Text>
            <Text variant="bodyMedium" style={muted}>
              {t('dictate.example')}
            </Text>
            <DictationField
              label={t('dictate.label')}
              value={transcript}
              onChange={setTranscript}
              maxLength={MAX_STOCK_TRANSCRIPT}
              disabled={busy}
              onListening={setListening}
              testID="dictate-text"
            />
            {error ? (
              <HelperText type="error" testID="dictate-error">
                {error === 'ai_nothing_seen'
                  ? t('dictate.nothing')
                  : t(`import.errors.${error}`, { ns: 'recipes' })}
              </HelperText>
            ) : null}
            {email === null ? (
              <SignInHint
                onOpenSettings={() => router.push('/settings/online')}
                testID="dictate-sign-in"
              />
            ) : null}
            {busy ? (
              <View style={styles.busy} testID="dictate-busy">
                <ActivityIndicator />
                <Text style={muted}>{t('dictate.working')}</Text>
              </View>
            ) : null}
          </>
        ) : (
          <View style={styles.review} testID="dictate-review">
            <View>
              <Text variant="titleMedium">{t('dictate.found', { count: rows.length })}</Text>
              <Text variant="bodySmall" style={muted}>
                {t('dictate.hint')}
              </Text>
            </View>
            {newPlaces.length > 0 ? (
              <CardGroup title={t('dictate.newPlaces')}>
                {newPlaces.map(([key, place]) => (
                  <View key={key} style={styles.place}>
                    <Check
                      label={placeLabel(place)}
                      checked={adds(place)}
                      onPress={() =>
                        setRefused((current) =>
                          current.includes(key)
                            ? current.filter((other) => other !== key)
                            : [...current, key],
                        )
                      }
                      testID={`dictate-place-${key}`}
                    />
                    <Text variant="bodyLarge" style={styles.lineText}>
                      {placeLabel(place)}
                    </Text>
                  </View>
                ))}
              </CardGroup>
            ) : null}
            <Card>{rows.map(line)}</Card>
            <Button icon="pencil-outline" onPress={() => setRows(null)} testID="dictate-again">
              {t('dictate.again')}
            </Button>
          </View>
        )}
      </ScrollView>
      <BottomBar>
        {rows === null ? (
          <Button
            mode="contained"
            icon="creation-outline"
            style={styles.save}
            contentStyle={styles.saveContent}
            disabled={busy || listening || email === null || transcript.trim().length < 3}
            onPress={() => void read()}
            testID="dictate-read"
          >
            {t('dictate.read')}
          </Button>
        ) : (
          <Button
            mode="contained"
            icon="check"
            style={styles.save}
            contentStyle={styles.saveContent}
            disabled={kept.length === 0}
            onPress={save}
            testID="dictate-save"
          >
            {t('shelf.save', { count: kept.length })}
          </Button>
        )}
      </BottomBar>
      <LeaveQuestion active={transcript.trim() !== '' && !saved} body={t('dictate.leave')} />
      {editingRow ? (
        <ShelfRowDialog
          key={editingRow.key}
          row={editingRow}
          foods={foods}
          resolve={resolve}
          onCancel={() => setEditing(null)}
          onApply={(next) => {
            const others = new Set(rows?.map((row) => row.key !== next.key && row.existingId));
            const changed: DictatedRow = {
              ...editingRow,
              ...next,
              expiresOn: next.expiresOn ?? null,
              newPlace: next.newPlace ?? null,
              placeMissing: editingRow.placeMissing && !next.placeId,
              confidence: 'high',
            };
            update(changed.key, {
              ...changed,
              existingId: notedAs(
                changed,
                stock.filter((item) => !others.has(item.id)),
              ),
            });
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
  review: { gap: spacing.md },
  busy: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 12, paddingLeft: 4 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  lineText: { flex: 1, gap: 2 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 4, paddingRight: 12 },
  save: { flex: 1 },
  saveContent: { minHeight: 48 },
});

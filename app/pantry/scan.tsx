// Scan a barcode on a food pack. Works for codes from any country: the number is globally
// unique, so the region only decides which product names are preferred. Scanning stays on after
// each product, so a whole shopping bag can be put away one pack after another.
import { CameraView, useCameraPermissions } from 'expo-camera';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, IconButton, Snackbar, Surface, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';
import { useDb, useDbQuery } from '@/db/DatabaseProvider';
import {
  addInventoryItem,
  listShoppingNow,
  markBought,
  type ShoppingRow,
} from '@/db/repositories/pantry';
import { addStore, lastUsedStoreId, listStores, recordPrice } from '@/db/repositories/prices';
import { parseGtin } from '@/features/barcode/gtin';
import { LOOKUP_REGIONS } from '@/features/barcode/regions';
import { rememberScan, resolveBarcode, type ScanDraft } from '@/features/barcode/resolve';
import { ScanResultDialog, type ScanAnswer } from '@/features/pantry/components/ScanResultDialog';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { fold } from '@/features/search/text';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { Chip, useKeyboardSpace } from '@/ui';

/** The same code is not read again for this long, so one pack is not scanned ten times. */
const REPEAT_MS = 2500;

export default function ScanScreen() {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const db = useDb();
  const { language } = useLanguage();
  const { scanRegion, setPreference } = usePreferences();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const [permission, requestPermission] = useCameraPermissions();
  const stores = useDbQuery(listStores);
  const shopping = useDbQuery(listShoppingNow);
  const [draft, setDraft] = useState<ScanDraft | undefined>(undefined);
  const [line, setLine] = useState<ShoppingRow | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [torch, setTorch] = useState(false);
  const [manual, setManual] = useState('');
  const [regionOpen, setRegionOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const last = useRef<{ code: string; at: number } | null>(null);

  useEffect(() => {
    void activateKeepAwakeAsync('scan');
    return () => void deactivateKeepAwake('scan');
  }, []);

  const handleCode = useCallback(
    async (raw: string, fromCamera: boolean) => {
      if (busy || draft) return;
      const gtin = parseGtin(raw);
      const now = Date.now();
      if (
        fromCamera &&
        last.current &&
        last.current.code === raw &&
        now - last.current.at < REPEAT_MS
      ) {
        return;
      }
      last.current = { code: raw, at: now };
      if (!gtin) {
        if (!fromCamera) setMessage(t('scan.invalid'));
        return;
      }
      setBusy(true);
      try {
        const result = await resolveBarcode(db, gtin, scanRegion, language);
        const needle = fold(result.name);
        setLine(
          shopping.find(
            (row) =>
              !row.checked &&
              ((result.ingredientId !== null && row.ingredientId === result.ingredientId) ||
                (needle !== '' &&
                  (fold(row.name).includes(needle) || needle.includes(fold(row.name))))),
          ),
        );
        setDraft(result);
        setManual('');
      } finally {
        setBusy(false);
      }
    },
    [busy, draft, db, language, scanRegion, shopping, t],
  );

  const save = (answer: ScanAnswer) => {
    if (!draft) return;
    const storeId = answer.store.newName
      ? addStore(db, answer.store.newName)
      : answer.store.storeId;
    rememberScan(db, {
      code: draft.code,
      name: answer.name,
      brand: draft.brand,
      ingredientId: answer.ingredientId,
      quantity: answer.quantity,
      unit: answer.unit,
    });
    if (answer.destination === 'list' && line) {
      markBought(db, line.id, {
        quantity: answer.quantity,
        unit: answer.unit,
        priceCents: answer.priceCents,
        storeId,
        barcode: draft.code,
      });
    } else {
      addInventoryItem(db, {
        ingredientId: answer.ingredientId,
        name: answer.name,
        quantity: answer.quantity,
        unit: answer.unit,
        location: answer.location,
        placeId: answer.placeId,
        expiresOn: answer.expiresOn,
        priceCents: answer.priceCents,
        storeId,
        barcode: draft.code,
      });
      if (answer.priceCents !== null) {
        recordPrice(db, {
          ingredientId: answer.ingredientId,
          name: answer.name,
          storeId,
          priceCents: answer.priceCents,
          packQuantity: answer.quantity ?? 1,
          packUnit: answer.unit ?? 'pc',
        });
      }
    }
    setMessage(
      answer.destination === 'list' && line
        ? t('scan.tickedLine', { name: line.name })
        : t('scan.added', { name: answer.name }),
    );
    setDraft(undefined);
    setLine(undefined);
  };

  const { space, area } = useKeyboardSpace();
  const granted = permission?.granted === true;
  return (
    <View {...area} style={[styles.screen, { backgroundColor: '#000', paddingBottom: space }]}>
      <View style={styles.camera}>
        {granted ? (
          <>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              enableTorch={torch}
              barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
              onBarcodeScanned={({ data }) => void handleCode(data, true)}
            />
            <View style={styles.frame} pointerEvents="none" />
            <IconButton
              icon={torch ? 'flashlight' : 'flashlight-off'}
              mode="contained-tonal"
              style={styles.torch}
              onPress={() => setTorch((on) => !on)}
              accessibilityLabel={t('scan.torch')}
              testID="scan-torch"
            />
          </>
        ) : (
          <View style={styles.permission}>
            <Text variant="titleMedium" style={styles.light}>
              {t('scan.permissionTitle')}
            </Text>
            <Text variant="bodyMedium" style={styles.light}>
              {t('scan.permissionBody')}
            </Text>
            <Button
              mode="contained"
              onPress={() => void requestPermission()}
              testID="scan-permission"
            >
              {t('scan.permissionButton')}
            </Button>
          </View>
        )}
      </View>

      <Surface style={styles.panel} elevation={3}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.panelContent}>
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            {mode === 'shopping' ? t('scan.hintShopping') : t('scan.hintStock')}
          </Text>
          <View style={styles.manual}>
            <StableTextInput
              label={t('scan.manual')}
              value={manual}
              keyboardType="number-pad"
              style={styles.manualInput}
              testID="scan-manual"
              onChangeText={setManual}
              onSubmitEditing={() => void handleCode(manual, false)}
            />
            <Button
              mode="contained-tonal"
              onPress={() => void handleCode(manual, false)}
              loading={busy}
              testID="scan-manual-go"
            >
              {t('scan.look')}
            </Button>
          </View>
          <View style={styles.regionRow}>
            <Chip icon="earth" onPress={() => setRegionOpen((open) => !open)} testID="scan-region">
              {t('scan.region', { region: t(`regions.${scanRegion}`) })}
            </Chip>
          </View>
          {regionOpen ? (
            <View style={styles.regions}>
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {t('scan.regionHint')}
              </Text>
              <View style={styles.chips}>
                {LOOKUP_REGIONS.map((region) => (
                  <Chip
                    key={region}
                    selected={scanRegion === region}
                    onPress={() => {
                      setPreference('scanRegion', region);
                      setRegionOpen(false);
                    }}
                    testID={`scan-region-${region}`}
                  >
                    {t(`regions.${region}`)}
                  </Chip>
                ))}
              </View>
            </View>
          ) : null}
        </ScrollView>
      </Surface>

      <ScanResultDialog
        draft={draft}
        stores={stores}
        lastStoreId={draft ? lastUsedStoreId(db) : null}
        line={line}
        today={new Date()}
        onCancel={() => {
          setDraft(undefined);
          setLine(undefined);
        }}
        onSave={save}
      />
      <Snackbar visible={message !== null} onDismiss={() => setMessage(null)} duration={2500}>
        {message ?? ''}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  camera: { flex: 1, minHeight: 240, justifyContent: 'center' },
  frame: {
    position: 'absolute',
    alignSelf: 'center',
    width: '78%',
    height: 140,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.85)',
  },
  torch: { position: 'absolute', top: spacing.md, right: spacing.md },
  permission: { padding: spacing.lg, gap: spacing.md, alignItems: 'center' },
  light: { color: '#fff', textAlign: 'center' },
  panel: { borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '48%' },
  panelContent: { padding: spacing.md, gap: spacing.sm },
  manual: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  manualInput: { flex: 1 },
  regionRow: { flexDirection: 'row' },
  regions: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});

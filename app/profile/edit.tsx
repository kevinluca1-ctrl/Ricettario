import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbMutation, useDbQuery } from '@/db/DatabaseProvider';
import { localizedName } from '@/db/repositories/ingredients';
import { getProfile, saveProfile, type ProfileInput } from '@/db/repositories/profile';
import { COOKING_LEVELS, type CookingLevel } from '@/db/schema/types';
import { useAtlas } from '@/features/atlas/useAtlas';
import { regionOfCountry } from '@/features/barcode/regions';
import { LeaveQuestion } from '@/features/pantry/components/LeaveQuestion';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { PickDialog } from '@/features/profile/PickDialog';
import { ProfilePhotoButton } from '@/features/profile/ProfilePhotoButton';
import { TermField } from '@/features/recipes/components/TermPicker';
import { SUPPORTED_LANGUAGES } from '@/i18n/languages';
import { countryName, listCountries } from '@/lib/countries';
import { spacing } from '@/theme';
import { BottomBar, Card, Chip, ListRow, StableTextInput, SwitchRow } from '@/ui';

const NAME_MAX = 60;
const ABOUT_MAX = 300;

type Picking = 'home' | 'origin' | 'region' | null;

export default function EditProfileScreen() {
  const { t } = useTranslation();
  const { t: tp } = useTranslation('pantry');
  const theme = useTheme();
  const mutate = useDbMutation();
  const profile = useDbQuery(getProfile);
  const { language, places } = useAtlas();
  const { scanRegion, setPreference } = usePreferences();
  const [draft, setDraft] = useState<ProfileInput>(() => {
    const { photo: _photo, ...input } = profile;
    return input;
  });
  const [changed, setChanged] = useState(false);
  const [saved, setSaved] = useState(false);
  const [picking, setPicking] = useState<Picking>(null);
  // Only once the leave question is switched off.
  useEffect(() => {
    if (saved) router.back();
  }, [saved]);

  const set = (patch: Partial<ProfileInput>) => {
    setChanged(true);
    setDraft((current) => ({ ...current, ...patch }));
  };
  const countries = listCountries(language).map(({ code, name }) => ({ id: code, label: name }));
  const nameOf = (code: string | null) =>
    code ? countryName(code, language) : t('profile.notGiven');
  const originPlace = (places.children.get(null) ?? []).find(
    (place) => place.isoCode !== null && place.isoCode === draft.originCountry,
  );
  const regions = originPlace ? (places.children.get(originPlace.id) ?? []) : [];
  const region = regions.find((place) => place.id === draft.originPlaceId);
  const shopping = draft.homeCountry ? regionOfCountry(draft.homeCountry) : null;
  const muted = { color: theme.colors.onSurfaceVariant };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: t('profile.edit') }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ProfilePhotoButton profile={{ name: draft.name, photo: profile.photo }} />
        <Text variant="bodySmall" style={[styles.center, muted]}>
          {t('profile.private')}
        </Text>
        <StableTextInput
          label={t('profile.fields.name')}
          value={draft.name}
          onChangeText={(name) => set({ name })}
          maxLength={NAME_MAX}
          autoComplete="name"
          testID="profile-name"
        />
        <StableTextInput
          label={t('profile.fields.about')}
          value={draft.about}
          onChangeText={(about) => set({ about })}
          maxLength={ABOUT_MAX}
          multiline
          testID="profile-about-field"
        />

        <Card>
          <ListRow
            icon="home-outline"
            title={t('profile.fields.homeCountry')}
            value={nameOf(draft.homeCountry)}
            onPress={() => setPicking('home')}
            testID="profile-home"
          />
          {shopping && shopping !== scanRegion ? (
            <View style={styles.suggestion} testID="profile-region-suggestion">
              <Text variant="bodySmall" style={muted}>
                {t('profile.barcodes', { region: tp(`regions.${scanRegion}`) })}
              </Text>
              <Button
                compact
                style={styles.flush}
                onPress={() => setPreference('scanRegion', shopping)}
                testID="profile-region-use"
              >
                {t('profile.barcodesUse', { region: tp(`regions.${shopping}`) })}
              </Button>
            </View>
          ) : null}
          <ListRow
            divider
            icon="map-marker-outline"
            title={t('profile.fields.originCountry')}
            value={nameOf(draft.originCountry)}
            onPress={() => setPicking('origin')}
            testID="profile-origin"
          />
          {regions.length > 0 ? (
            <ListRow
              divider
              icon="map-outline"
              title={t('profile.fields.region')}
              value={region ? localizedName(region.names, language) : t('profile.notGiven')}
              onPress={() => setPicking('region')}
              testID="profile-origin-region"
            />
          ) : null}
        </Card>

        <View style={styles.field}>
          <Text variant="labelLarge">{t('profile.fields.languages')}</Text>
          <View style={styles.chips}>
            {SUPPORTED_LANGUAGES.map((code) => {
              const on = draft.languages.includes(code);
              return (
                <Chip
                  key={code}
                  selected={on}
                  onPress={() =>
                    set({
                      languages: on
                        ? draft.languages.filter((other) => other !== code)
                        : [...draft.languages, code],
                    })
                  }
                  testID={`profile-language-${code}`}
                >
                  {t(`language.${code}`)}
                </Chip>
              );
            })}
          </View>
        </View>

        <TermField
          kind="cuisine"
          multiple
          label={t('profile.fields.cuisines')}
          value={draft.cuisines}
          onChange={(cuisines) => set({ cuisines })}
          testID="profile-cuisines"
        />

        <View style={styles.field}>
          <Text variant="labelLarge">{t('profile.fields.level')}</Text>
          <View style={styles.chips}>
            {COOKING_LEVELS.map((level: CookingLevel) => (
              <Chip
                key={level}
                selected={draft.level === level}
                onPress={() => set({ level: draft.level === level ? null : level })}
                testID={`profile-level-${level}`}
              >
                {t(`profile.levels.${level}`)}
              </Chip>
            ))}
          </View>
        </View>

        <Card>
          <SwitchRow
            icon="file-account-outline"
            title={t('profile.fields.nameOnPdf')}
            description={t('profile.nameOnPdfHint')}
            value={draft.nameOnPdf}
            onChange={(nameOnPdf) => set({ nameOnPdf })}
            testID="profile-name-on-pdf"
          />
        </Card>
      </ScrollView>
      <BottomBar>
        <Button
          mode="contained"
          style={styles.grow}
          disabled={saved}
          onPress={() => {
            mutate((db) => saveProfile(db, draft));
            setSaved(true);
          }}
          testID="profile-save"
        >
          {t('profile.save')}
        </Button>
      </BottomBar>
      <LeaveQuestion active={changed && !saved} body={t('profile.leave')} />
      {picking === 'home' ? (
        <PickDialog
          title={t('profile.fields.homeCountry')}
          options={countries}
          value={draft.homeCountry}
          clearable
          onPick={(homeCountry) => set({ homeCountry })}
          onDismiss={() => setPicking(null)}
        />
      ) : null}
      {picking === 'origin' ? (
        <PickDialog
          title={t('profile.fields.originCountry')}
          options={countries}
          value={draft.originCountry}
          clearable
          onPick={(originCountry) =>
            set({
              originCountry,
              originPlaceId: originCountry === draft.originCountry ? draft.originPlaceId : null,
            })
          }
          onDismiss={() => setPicking(null)}
        />
      ) : null}
      {picking === 'region' ? (
        <PickDialog
          title={t('profile.fields.region')}
          options={regions.map((place) => ({
            id: place.id,
            label: localizedName(place.names, language),
          }))}
          value={draft.originPlaceId}
          clearable
          onPick={(originPlaceId) => set({ originPlaceId })}
          onDismiss={() => setPicking(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.md, gap: 20, paddingBottom: spacing.xl },
  center: { textAlign: 'center' },
  field: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  suggestion: { alignItems: 'flex-start', paddingLeft: 54, paddingRight: spacing.md },
  flush: { marginLeft: -spacing.sm },
  grow: { flex: 1 },
});

import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, HelperText, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { AiBlock } from '@/features/account/useAiAccess';
import { GuideTarget } from '@/features/guide/GuideTarget';
import { spacing } from '@/theme';
import { Chip, StableTextInput, SwitchRow } from '@/ui';

import type { AiError } from '../ai/aiClient';
import type { ComposeWishes, DietWords } from '../composed';
import { AiHint } from './AiHint';

const SERVINGS = [1, 2, 4, 6, 8];
const TIMES = [null, 30, 60, 120];

type Props = {
  /** The dish has a name, so there is something to write. */
  ready: boolean;
  wishes: ComposeWishes;
  onWishesChange: (wishes: ComposeWishes) => void;
  profile: DietWords;
  /** Why the AI is not open, or null. */
  blocked: AiBlock | null;
  busy: boolean;
  error: AiError | null;
  onWrite: () => void;
  onCancel: () => void;
  onOpenSettings: () => void;
};

/** "Let the AI write a draft": a few optional wishes, then a complete recipe to review. */
export function DraftSection({
  ready,
  wishes,
  onWishesChange,
  profile,
  blocked,
  busy,
  error,
  onWrite,
  onCancel,
  onOpenSettings,
}: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const muted = { color: theme.colors.onSurfaceVariant };
  const set = (patch: Partial<ComposeWishes>) => onWishesChange({ ...wishes, ...patch });
  const profileWords = [
    ...profile.diets,
    ...(profile.without.length > 0
      ? [t('start.draft.without', { list: profile.without.join(', ') })]
      : []),
  ].join(', ');

  if (blocked !== null) {
    return <AiHint blocked={blocked} onOpenSettings={onOpenSettings} testID="draft-sign-in" />;
  }
  if (busy) {
    return (
      <View style={styles.busy} testID="draft-busy">
        <ActivityIndicator />
        <Text variant="bodyMedium" style={styles.flex}>
          {t('start.draft.busy')}
        </Text>
        <Button onPress={onCancel} testID="draft-cancel">
          {t('form.cancel')}
        </Button>
      </View>
    );
  }
  return (
    <View style={styles.section}>
      <Text variant="labelLarge">{t('form.fields.servings')}</Text>
      <View style={styles.chips}>
        {SERVINGS.map((count) => (
          <Chip
            key={count}
            selected={wishes.servings === count}
            onPress={() => set({ servings: count })}
            testID={`draft-servings-${count}`}
          >
            {String(count)}
          </Chip>
        ))}
      </View>
      <Text variant="labelLarge">{t('start.draft.time')}</Text>
      <View style={styles.chips}>
        {TIMES.map((minutes) => (
          <Chip
            key={minutes ?? 'any'}
            selected={wishes.maxMinutes === minutes}
            onPress={() => set({ maxMinutes: minutes })}
            testID={`draft-time-${minutes ?? 'any'}`}
          >
            {minutes === null ? t('start.draft.anyTime') : t('start.draft.upTo', { minutes })}
          </Chip>
        ))}
      </View>
      <StableTextInput
        label={t('start.draft.wish')}
        value={wishes.wish}
        onChangeText={(wish) => set({ wish })}
        maxLength={300}
        multiline
        testID="draft-wish"
      />
      {profileWords ? (
        <SwitchRow
          title={t('start.draft.profile')}
          description={profileWords}
          value={wishes.useProfile}
          onChange={(useProfile) => set({ useProfile })}
          testID="draft-profile"
        />
      ) : null}
      {error ? (
        <HelperText type="error" testID="draft-error">
          {t(`import.errors.${error}`)}
        </HelperText>
      ) : null}
      <GuideTarget at="aiDraft.compose" shape="pill">
        <Button
          mode="contained"
          icon="creation-outline"
          disabled={!ready}
          onPress={onWrite}
          testID="draft-write"
        >
          {t('start.draft.button')}
        </Button>
      </GuideTarget>
      <Text variant="bodySmall" style={muted}>
        {ready ? t('start.draft.note') : t('start.needsName')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  busy: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 },
  flex: { flex: 1 },
});

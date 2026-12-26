// "Good to know" in the recipe form: a text about the dish itself, saved with the recipe. The AI
// can write a draft from the name; like every suggestion it is only kept when the user saves it.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Button, HelperText } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useAiAccess } from '@/features/account/useAiAccess';
import { useAiPaused } from '@/features/guide/store';
import { writeLearnCardWithAi, type AiError } from '@/features/import/ai/aiClient';
import type { Language } from '@/i18n/languages';

import { formStyles } from './FormSection';

type Props = {
  title: string;
  empty: boolean;
  /** Language the recipe is written in. */
  language: Language;
  onWritten: (text: string) => void;
  /** The text field. */
  children: ReactNode;
};

export function GoodToKnowField({ title, empty, language, onWritten, children }: Props) {
  const { t } = useTranslation('recipes');
  const { blocked } = useAiAccess();
  const aiPaused = useAiPaused();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AiError | null>(null);
  const name = title.trim();
  // The user may go on editing while the AI writes: hand the text to the newest form state.
  const deliver = useRef(onWritten);
  useEffect(() => {
    deliver.current = onWritten;
  });

  const write = async () => {
    setBusy(true);
    setError(null);
    const result = await writeLearnCardWithAi({
      subject: 'dish',
      name: name.slice(0, 200),
      context: '',
      uiLanguage: language,
    });
    setBusy(false);
    if (result.ok) deliver.current(result.data.text);
    else setError(result.error);
  };

  return (
    <View>
      {children}
      <HelperText type="info">{t('form.goodToKnowHint')}</HelperText>
      {empty && blocked === null && !aiPaused && name.length > 2 ? (
        <Button
          mode="outlined"
          icon="creation-outline"
          loading={busy}
          disabled={busy}
          onPress={() => void write()}
          style={formStyles.start}
          testID="write-good-to-know"
        >
          {t('form.goodToKnowWrite')}
        </Button>
      ) : null}
      {error ? (
        <HelperText type="error" testID="good-to-know-error">
          {t(`import.errors.${error}`)}
        </HelperText>
      ) : null}
    </View>
  );
}

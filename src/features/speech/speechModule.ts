// The phone's speech recognition. The native part is missing in the web preview and in an app
// that was built before it was added; then there is no microphone button and typing still works.
import { requireOptionalNativeModule } from 'expo';
import type { ExpoSpeechRecognitionModuleType } from 'expo-speech-recognition/build/ExpoSpeechRecognitionModule.types';

import type { Language } from '@/i18n/languages';

export type SpeechModule = Pick<
  ExpoSpeechRecognitionModuleType,
  | 'start'
  | 'stop'
  | 'abort'
  | 'addListener'
  | 'requestMicrophonePermissionsAsync'
  | 'getSupportedLocales'
  | 'supportsOnDeviceRecognition'
  | 'isRecognitionAvailable'
  | 'androidTriggerOfflineModelDownload'
>;

export const speechModule = (): SpeechModule | null =>
  requireOptionalNativeModule<SpeechModule>('ExpoSpeechRecognition');

const LOCALES: Record<Language, string> = { de: 'de-DE', en: 'en-US', it: 'it-IT' };

export type SpeechWay = {
  locale: string;
  /**
   * "device": recognized on the phone; "service": by the phone's speech service, which may send
   * the audio to its maker; "none": the phone cannot do it.
   */
  way: 'device' | 'service' | 'none';
  /** The phone could do it itself once the language is downloaded. */
  downloadable: boolean;
};

/** How this phone can recognize the language: on the phone itself wherever that is possible. */
export async function speechWay(module: SpeechModule, language: Language): Promise<SpeechWay> {
  const wanted = LOCALES[language];
  const pick = (locales: readonly string[]) =>
    locales.find((locale) => locale.replace('_', '-') === wanted) ??
    locales.find((locale) => locale.toLowerCase().split(/[-_]/)[0] === language);
  let downloadable = false;
  if (module.supportsOnDeviceRecognition()) {
    try {
      const { locales, installedLocales } = await module.getSupportedLocales({});
      const installed = pick(installedLocales);
      if (installed) return { locale: installed, way: 'device', downloadable: false };
      downloadable = pick(locales) !== undefined;
    } catch {
      // Not every phone answers; its speech service is asked instead.
    }
  }
  return {
    locale: wanted,
    way: module.isRecognitionAvailable() ? 'service' : 'none',
    downloadable,
  };
}

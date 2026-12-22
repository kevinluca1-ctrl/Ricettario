import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { useLanguage } from '@/i18n/LanguageProvider';

import { speechModule, speechWay, type SpeechWay } from './speechModule';

export type SpeechProblem = 'permission' | 'unavailable' | 'network' | 'language' | 'failed';

/** Errors that only mean "a pause"; the phone is asked to go on listening. */
const PAUSES: readonly string[] = ['no-speech', 'speech-timeout', 'aborted', 'client', 'busy'];
const PROBLEMS: Readonly<Record<string, SpeechProblem>> = {
  'not-allowed': 'permission',
  'service-not-allowed': 'unavailable',
  network: 'network',
  'language-not-supported': 'language',
};
/** Rounds in which nothing was heard before the microphone is switched off. */
const QUIET_ROUNDS = 3;
const PAUSE_MS = 250;

/**
 * Listens until the user stops. The phone ends a round after a pause, so rounds follow each
 * other. Every finished piece goes to `onText`; no audio is stored.
 */
export function useDictation(onText: (text: string) => void) {
  const { language } = useLanguage();
  const { speechService, setPreference } = usePreferences();
  const [module] = useState(speechModule);
  const [listening, setListening] = useState(false);
  /** What is being said right now, not final yet. */
  const [interim, setInterim] = useState('');
  const [problem, setProblem] = useState<SpeechProblem | null>(null);
  /** The phone's speech service has to be allowed first. */
  const [asking, setAsking] = useState<SpeechWay | null>(null);
  const [downloading, setDownloading] = useState(false);

  const wanted = useRef(false);
  const way = useRef<SpeechWay | null>(null);
  const pending = useRef('');
  const quiet = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deliver = useRef(onText);
  useEffect(() => {
    deliver.current = onText;
  });

  const finish = useCallback(() => {
    wanted.current = false;
    if (timer.current) clearTimeout(timer.current);
    setListening(false);
  }, []);

  const round = useCallback(() => {
    if (!module || !way.current) return;
    try {
      module.start({
        lang: way.current.locale,
        interimResults: true,
        continuous: true,
        addsPunctuation: true,
        requiresOnDeviceRecognition: way.current.way === 'device',
      });
    } catch {
      setProblem('failed');
      finish();
    }
  }, [module, finish]);

  useEffect(() => {
    if (!module) return undefined;
    const take = (text: string) => {
      pending.current = '';
      setInterim('');
      if (text.trim() === '') return;
      quiet.current = 0;
      deliver.current(text.trim());
    };
    const subscriptions = [
      module.addListener('result', (event) => {
        const text = event.results[0]?.transcript ?? '';
        if (event.isFinal) take(text);
        else {
          pending.current = text;
          setInterim(text);
        }
      }),
      module.addListener('error', (event) => {
        if (PAUSES.includes(event.error)) return;
        setProblem(PROBLEMS[event.error] ?? 'failed');
        finish();
      }),
      module.addListener('end', () => {
        quiet.current += 1;
        // Some phones end a round without calling its last words final.
        take(pending.current);
        if (!wanted.current) return;
        if (quiet.current >= QUIET_ROUNDS) finish();
        else timer.current = setTimeout(round, PAUSE_MS);
      }),
    ];
    const app = AppState.addEventListener('change', (state) => {
      if (state !== 'background' || !wanted.current) return;
      finish();
      module.stop();
    });
    return () => {
      subscriptions.forEach((subscription) => subscription.remove());
      app.remove();
      if (timer.current) clearTimeout(timer.current);
      if (wanted.current) module.abort();
      wanted.current = false;
    };
  }, [module, finish, round]);

  const listen = async (chosen: SpeechWay) => {
    if (!module) return;
    const permission = await module.requestMicrophonePermissionsAsync();
    if (!permission.granted) {
      setProblem('permission');
      return;
    }
    way.current = chosen;
    quiet.current = 0;
    wanted.current = true;
    setListening(true);
    round();
  };

  const start = async () => {
    if (!module || wanted.current) return;
    setProblem(null);
    setDownloading(false);
    try {
      const found = await speechWay(module, language);
      if (found.way === 'none') setProblem('unavailable');
      else if (found.way === 'service' && !speechService) setAsking(found);
      else await listen(found);
    } catch {
      setProblem('failed');
    }
  };

  return {
    available: module !== null,
    listening,
    interim,
    problem,
    asking,
    downloading,
    start: () => void start(),
    stop: () => {
      finish();
      module?.stop();
    },
    allowService: () => {
      const found = asking;
      setAsking(null);
      setPreference('speechService', true);
      if (found) void listen(found).catch(() => setProblem('failed'));
    },
    download: () => {
      const found = asking;
      setAsking(null);
      if (!module || !found) return;
      setDownloading(true);
      module.androidTriggerOfflineModelDownload({ locale: found.locale }).catch(() => {
        setDownloading(false);
        setProblem('failed');
      });
    },
    decline: () => setAsking(null),
  };
}

import { useCallback, useRef, useState } from 'react';

interface SpeechRecognitionEventLike {
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechCtor = new () => SpeechRecognitionLike;

function getSpeechCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function useVoiceDictation(onText: (chunk: string) => void) {
  const [listening, setListening] = useState(false);
  const [lang, setLang] = useState<'en-US' | 'ar-EG'>('en-US');
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  const supported = Boolean(getSpeechCtor());

  const stop = useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }
    setListening(false);
  }, []);

  const toggle = useCallback(() => {
    setError(null);
    if (listening) {
      stop();
      return;
    }
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setError('Voice dictation not supported on this browser.');
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = lang;
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (e) => {
        const last = e.results[e.results.length - 1];
        if (last && last.isFinal && last[0]?.transcript) {
          onText(last[0].transcript.trim());
        }
      };
      rec.onerror = (e) => {
        setError(
          e.error === 'network'
            ? 'Voice dictation needs internet on this phone — please type offline.'
            : e.error === 'not-allowed'
              ? 'Microphone permission blocked.'
              : 'Dictation stopped.'
        );
        setListening(false);
      };
      rec.onend = () => setListening(false);
      recRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setError('Could not start microphone.');
      setListening(false);
    }
  }, [lang, listening, onText, stop]);

  return { supported, listening, lang, setLang, error, toggle, stop };
}

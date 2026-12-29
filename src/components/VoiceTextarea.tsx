import { Mic, MicOff } from 'lucide-react';
import { useCallback } from 'react';
import { useVoiceDictation } from '../hooks/useVoiceDictation';

interface VoiceTextareaProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  rows?: number;
  required?: boolean;
}

export function VoiceTextarea({
  label,
  value,
  onChange,
  placeholder,
  rows = 3,
  required,
}: VoiceTextareaProps) {
  const appendChunk = useCallback(
    (chunk: string) => {
      onChange(value ? `${value.trimEnd()} ${chunk}` : chunk);
    },
    [onChange, value]
  );

  const voice = useVoiceDictation(appendChunk);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
        {voice.supported && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => voice.setLang(voice.lang === 'en-US' ? 'ar-EG' : 'en-US')}
              className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              title="Toggle dictation language"
            >
              {voice.lang === 'en-US' ? 'EN' : 'AR'}
            </button>
            <button
              type="button"
              onClick={voice.toggle}
              className={`flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                voice.listening
                  ? 'animate-pulse bg-rose-600 text-white'
                  : 'border border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200'
              }`}
            >
              {voice.listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              {voice.listening ? 'Stop' : 'Dictate'}
            </button>
          </div>
        )}
      </div>
      <textarea
        dir="auto"
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      />
      {voice.error && <p className="text-xs text-amber-700 dark:text-amber-300">{voice.error}</p>}
    </div>
  );
}

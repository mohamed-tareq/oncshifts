import { Delete, Lock, LogOut } from 'lucide-react';
import { useState } from 'react';
import { verifyPin } from '../lib/pin';

interface PinLockScreenProps {
  pinHash: string;
  userName?: string;
  onUnlock: () => void;
  onSignOut: () => void;
}

export function PinLockScreen({ pinHash, userName, onUnlock, onSignOut }: PinLockScreenProps) {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState<string | null>(null);

  const press = async (d: string) => {
    setError(null);
    if (digits.length >= 6) return;
    const next = digits + d;
    setDigits(next);
    if (next.length >= 4) {
      const ok = await verifyPin(next, pinHash);
      if (ok) {
        setDigits('');
        onUnlock();
      } else if (next.length === 6) {
        setError('Incorrect PIN. Try again.');
        setDigits('');
      }
    }
  };

  const handleSubmit = async () => {
    const ok = await verifyPin(digits, pinHash);
    if (ok) {
      setDigits('');
      onUnlock();
    } else {
      setError('Incorrect PIN. Try again.');
      setDigits('');
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-slate-950 px-6 text-white">
      <div className="w-full max-w-xs space-y-6 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-700/90">
          <Lock className="h-7 w-7" />
        </div>
        <div>
          <h2 className="text-lg font-bold">OncShifts Locked</h2>
          {userName && <p className="mt-0.5 text-xs text-slate-400">{userName}</p>}
        </div>

        <div className="flex items-center justify-center gap-3 py-1" dir="ltr">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span
              key={i}
              className={`h-3.5 w-3.5 rounded-full border transition ${
                i < digits.length
                  ? 'border-teal-400 bg-teal-400'
                  : 'border-slate-600 bg-transparent'
              }`}
            />
          ))}
        </div>

        {error && <p className="text-xs font-semibold text-rose-400">{error}</p>}

        <div className="grid grid-cols-3 gap-3" dir="ltr">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => void press(n)}
              className="flex h-14 items-center justify-center rounded-2xl bg-slate-800 text-xl font-bold hover:bg-slate-700 active:scale-95"
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setError(null);
              setDigits((d) => d.slice(0, -1));
            }}
            className="flex h-14 items-center justify-center rounded-2xl bg-slate-900 text-slate-300 hover:bg-slate-800"
            aria-label="Backspace"
          >
            <Delete className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => void press('0')}
            className="flex h-14 items-center justify-center rounded-2xl bg-slate-800 text-xl font-bold hover:bg-slate-700 active:scale-95"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={digits.length < 4}
            className="flex h-14 items-center justify-center rounded-2xl bg-teal-700 text-xs font-bold hover:bg-teal-600 disabled:opacity-40"
          >
            OK
          </button>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out instead
        </button>
      </div>
    </div>
  );
}

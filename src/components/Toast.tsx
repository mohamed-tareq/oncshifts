import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function ToastStack() {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[80] flex flex-col items-center gap-2 px-4">
      {toasts.map((t) => {
        const style =
          t.tone === 'success'
            ? 'bg-emerald-900 text-emerald-50 border-emerald-700'
            : t.tone === 'warning'
              ? 'bg-amber-900 text-amber-50 border-amber-700'
              : t.tone === 'error'
                ? 'bg-red-900 text-red-50 border-red-700'
                : 'bg-slate-900 text-white border-slate-700';

        const Icon =
          t.tone === 'success'
            ? CheckCircle2
            : t.tone === 'warning' || t.tone === 'error'
              ? AlertTriangle
              : Info;

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex w-full max-w-sm items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm font-medium shadow-lg ${style}`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="flex-1">{t.text}</span>
            <button
              onClick={() => dismissToast(t.id)}
              className="rounded p-0.5 opacity-75 hover:opacity-100"
              aria-label="Dismiss"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

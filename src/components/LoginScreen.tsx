import { ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { DEMO_PROFILES } from '../db/seed';
import { useI18n } from '../i18n/I18nContext';
import { APP_NAME } from '../lib/constants';

export function LoginScreen() {
  const { cloudConfigured, loginCloud, enterDemoMode, updateSettings } = useApp();
  const { t, lang } = useI18n();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoRole, setDemoRole] = useState('demo-res-1');

  const handleCloudSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await loginCloud(username, password);
      if (!res.ok) setError(res.error || 'Could not sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-teal-50 via-slate-50 to-slate-100 px-4 py-8 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => void updateSettings({ lang: lang === 'ar' ? 'en' : 'ar' })}
            className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {lang === 'ar' ? 'English' : 'العربية'}
          </button>
        </div>
        {/* Brand Header */}
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-700 shadow-md shadow-teal-900/20">
            <img src="./icon.svg" alt="OncShifts" className="h-14 w-14 rounded-xl" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {APP_NAME}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t('app.tagline')}
          </p>
        </div>

        {/* Cloud Login Card (shown when Supabase env configured) */}
        {cloudConfigured ? (
          <form
            onSubmit={handleCloudSubmit}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
              <ShieldCheck className="h-4 w-4 text-teal-600" />
              {t('login.cloudTitle')}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                {t('login.username')}
              </label>
              <input
                type="text"
                dir="ltr"
                autoCapitalize="none"
                autoCorrect="off"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. dr.sara"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                {t('login.password')}
              </label>
              <input
                type="password"
                dir="ltr"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-teal-700 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60"
            >
              {loading ? t('login.signingIn') : t('login.signIn')}
            </button>
          </form>
        ) : (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <p className="font-semibold">Cloud sync not connected yet (optional).</p>
            <p className="mt-1 opacity-90">
              Try the full app right now in offline Demo Mode below. When ready to connect your free Supabase
              project for multi-doctor sync, follow <span className="font-mono font-semibold">SETUP.md</span>.
            </p>
          </div>
        )}

        {/* Instant Offline Demo Mode */}
        <div className="space-y-3 rounded-2xl border border-teal-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
            <Sparkles className="h-4 w-4 text-teal-600" />
            {cloudConfigured ? t('login.demoOr') : t('login.demoTitle')}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Loads synthetic Egyptian pediatric hem/onc cases locally on this device so you can test handovers,
            outside lab photos, compression, OCR, and WhatsApp export safely.
          </p>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_PROFILES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setDemoRole(p.id)}
                className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                  demoRole === p.id
                    ? 'border-teal-600 bg-teal-50 text-teal-900 dark:bg-teal-950/50 dark:text-teal-100'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <div className="font-semibold">{p.display_name.replace('Dr. ', '').replace('Prof. ', '')}</div>
                <div className="text-[11px] uppercase opacity-70">{p.role}</div>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void enterDemoMode(demoRole)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-teal-700 dark:hover:bg-teal-600"
          >
            <UserCheck className="h-4 w-4" />
            {t('login.demoBtn')}
          </button>
        </div>

        <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
          {t('login.privacyTip')}
        </p>
      </div>
    </div>
  );
}

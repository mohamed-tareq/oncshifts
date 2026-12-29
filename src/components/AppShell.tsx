import {
  Calculator,
  CheckSquare,
  ClipboardList,
  CloudOff,
  History,
  Menu,
  RefreshCw,
  Wifi,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n/I18nContext';
import { APP_NAME } from '../lib/constants';
import { formatShiftLabel, todayISO } from '../lib/dates';

export type MainTab = 'board' | 'tasks' | 'calcs' | 'history' | 'menu';

interface AppShellProps {
  activeTab: MainTab;
  onTabChange: (tab: MainTab) => void;
  children: React.ReactNode;
}

export function AppShell({ activeTab, onTabChange, children }: AppShellProps) {
  const { online, syncing, pendingSync, settings, tasks, patients, triggerSync, updateSettings } = useApp();
  const { lang, t } = useI18n();

  const openTasksCount = tasks.filter(
    (tItem) => !tItem.is_done && patients.some((p) => p.id === tItem.patient_id && p.status === 'active')
  ).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Bar */}
      <header className="safe-pt sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <img src="./icon.svg" alt="OncShifts" className="h-8 w-8 rounded-lg shadow-sm" />
            <div>
              <div className="text-sm font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white">
                {APP_NAME}
              </div>
              <div className="text-[11px] font-medium text-slate-500" dir="ltr">
                {formatShiftLabel(todayISO())}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => void updateSettings({ lang: lang === 'ar' ? 'en' : 'ar' })}
              className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              title="Toggle English / Arabic UI"
            >
              {lang === 'ar' ? 'EN' : 'ع'}
            </button>

            <button
              onClick={() => void triggerSync()}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                settings.mode === 'demo'
                  ? 'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200'
                  : !online
                    ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
                    : pendingSync > 0
                      ? 'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
              }`}
              title="Sync status"
            >
              {settings.mode === 'demo' ? (
                <>
                  <span className="h-1.5 w-1.5 rounded-full bg-teal-600" />
                  {t('common.demo')}
                </>
              ) : !online ? (
                <>
                  <CloudOff className="h-3.5 w-3.5" />
                  {t('common.offline')}{pendingSync > 0 ? ` · ${pendingSync}` : ''}
                </>
              ) : syncing ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  {t('common.syncing')}
                </>
              ) : pendingSync > 0 ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5" />
                  {pendingSync} {t('common.pending')}
                </>
              ) : (
                <>
                  <Wifi className="h-3.5 w-3.5" />
                  {t('common.synced')}
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-2xl px-4 pt-3">{children}</main>

      {/* Bottom Tab Navigation */}
      <nav className="safe-pb fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto grid max-w-2xl grid-cols-5 px-1 pt-1.5">
          {(
            [
              ['board', t('nav.board'), ClipboardList],
              ['tasks', t('nav.tasks'), CheckSquare],
              ['calcs', t('nav.calcs'), Calculator],
              ['history', t('nav.history'), History],
              ['menu', t('nav.menu'), Menu],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => onTabChange(id)}
                className={`relative flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                  active
                    ? 'text-teal-700 dark:text-teal-400'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.5]' : ''}`} />
                <span>{label}</span>
                {id === 'tasks' && openTasksCount > 0 && (
                  <span className="absolute end-[26%] top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-bold text-white">
                    {openTasksCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

import {
  CloudOff,
  Download,
  Globe,
  Lock,
  LogOut,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  ScanText,
  Shield,
  Smartphone,
  Sun,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { DEMO_PROFILES } from '../db/seed';
import { useI18n } from '../i18n/I18nContext';
import { formatDateTime } from '../lib/dates';
import { warmOfflineOcrPack } from '../lib/ocr';
import { hashPin, isValidPin } from '../lib/pin';
import { exportBackupJson, importBackupJson } from '../lib/sync';
import type { AppTheme, UserRole } from '../types/clinical';

interface MenuViewProps {
  pwa?: {
    installAvailable: boolean;
    installed: boolean;
    promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
    checkForUpdates: () => Promise<'found' | 'latest' | 'offline' | 'unsupported'>;
  };
}

export function MenuView({ pwa }: MenuViewProps) {
  const {
    user,
    profiles,
    settings,
    online,
    syncing,
    pendingSync,
    failedSync,
    cloudConfigured,
    isAdmin,
    updateSettings,
    refreshAll,
    triggerSync,
    logout,
    forceLogout,
    switchDemoUser,
    adminCreateUser,
    adminToggleUserActive,
    resetDemoData,
    notify,
  } = useApp();
  const { t, lang } = useI18n();

  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrMsg, setOcrMsg] = useState<string | null>(null);
  const [confirmLogoutPending, setConfirmLogoutPending] = useState<number | null>(null);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [pinDraft, setPinDraft] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  // Admin create resident form
  const [newUser, setNewUser] = useState('');
  const [newDisplay, setNewDisplay] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('resident');
  const [adminErr, setAdminErr] = useState<string | null>(null);

  const handleWarmOcr = async () => {
    setOcrLoading(true);
    setOcrMsg('Downloading OCR engine (~12 MB once)…');
    const res = await warmOfflineOcrPack((_, label) => setOcrMsg(label));
    setOcrLoading(false);
    if (res.ok) {
      await updateSettings({ ocr_pack_cached: true });
      setOcrMsg(t('menu.ocrCached'));
      notify('Offline OCR pack cached on this device', 'success');
    } else {
      setOcrMsg(`Failed: ${res.error}`);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = await importBackupJson(text);
      if (!res.ok) {
        notify(res.error, 'error');
        return;
      }
      await refreshAll();
      notify(
        `Restored ${res.counts.patients} patient(s), ${res.counts.handovers} handover(s), ${res.counts.labs} lab(s)`,
        'success'
      );
    } catch {
      notify('Could not read backup file.', 'error');
    }
  };

  const handleLogout = async () => {
    const res = await logout();
    if (res.blocked) setConfirmLogoutPending(res.pendingCount || 1);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminErr(null);
    const res = await adminCreateUser({
      username: newUser,
      display_name: newDisplay,
      password: newPass,
      role: newRole,
    });
    if (!res.ok) setAdminErr(res.error || 'Could not create user.');
    else {
      setNewUser('');
      setNewDisplay('');
      setNewPass('');
    }
  };

  const backupOverdue =
    !settings.last_backup_at ||
    Date.now() - new Date(settings.last_backup_at).getTime() > 7 * 24 * 3600 * 1000;

  const activeTheme: AppTheme = settings.theme || (settings.dark_mode ? 'dark' : 'system');

  return (
    <div className="space-y-4 pb-24">
      {/* User card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-base font-bold text-slate-900 dark:text-white">
              {user?.display_name}
            </div>
            <div className="text-xs text-slate-500">
              <span dir="ltr">@{user?.username}</span> ·{' '}
              <span className="font-semibold uppercase text-teal-700 dark:text-teal-400">
                {user?.role}
              </span>{' '}
              · {settings.mode === 'demo' ? t('common.demo') : 'Cloud Sync'}
            </div>
          </div>
          <button
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <LogOut className="h-4 w-4" />
            {t('menu.signOut')}
          </button>
        </div>

        {confirmLogoutPending != null && (
          <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <p className="font-semibold">
              {confirmLogoutPending} unsynced offline change(s) waiting to upload.
            </p>
            <div className="mt-2 flex gap-2">
              <button
                onClick={() => setConfirmLogoutPending(null)}
                className="rounded-lg bg-white px-3 py-1.5 font-semibold text-slate-800 shadow-sm"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={() => void forceLogout()}
                className="rounded-lg bg-rose-700 px-3 py-1.5 font-semibold text-white"
              >
                {t('menu.signOut')}
              </button>
            </div>
          </div>
        )}

        {/* Quick demo role switcher */}
        {settings.mode === 'demo' && (
          <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="mb-1.5 text-[11px] font-semibold uppercase text-slate-500">
              Switch Demo Doctor
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DEMO_PROFILES.map((p) => (
                <button
                  key={p.id}
                  onClick={() => void switchDemoUser(p.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    user?.id === p.id
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {p.display_name.split(' ')[1]} ({p.role})
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Sync Status */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            {online ? (
              <RefreshCw className={`h-4 w-4 text-teal-600 ${syncing ? 'animate-spin' : ''}`} />
            ) : (
              <CloudOff className="h-4 w-4 text-amber-600" />
            )}
            {t('menu.syncStatus')}
          </div>
          {settings.mode === 'cloud' && cloudConfigured && (
            <button
              disabled={!online || syncing}
              onClick={() => void triggerSync()}
              className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
            >
              {syncing ? t('common.syncing') : t('menu.syncNow')}
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800">
            <div className="text-slate-500">{t('menu.pendingQueue')}</div>
            <div className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
              {pendingSync}
              {failedSync > 0 && (
                <span className="ms-1 text-xs text-rose-600">({failedSync} retry)</span>
              )}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800">
            <div className="text-slate-500">{t('menu.lastSynced')}</div>
            <div className="mt-0.5 text-xs font-semibold text-slate-900 dark:text-white">
              {settings.mode === 'demo'
                ? t('common.demo')
                : settings.last_sync_at
                  ? formatDateTime(settings.last_sync_at)
                  : '—'}
            </div>
          </div>
        </div>
      </div>

      {/* Appearance (3-way) + Arabic RTL Language + Privacy */}
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {/* Language */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Globe className="h-4 w-4 text-teal-600" />
            {t('menu.language')}
          </div>
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {(
              [
                ['en', 'English (LTR)'],
                ['ar', 'العربية (RTL)'],
              ] as const
            ).map(([code, label]) => (
              <button
                key={code}
                onClick={() => void updateSettings({ lang: code })}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  lang === code
                    ? 'bg-white text-teal-900 shadow-sm dark:bg-slate-900 dark:text-teal-300'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500">{t('menu.langNote')}</p>
        </div>

        {/* 3-way Theme */}
        <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="text-sm font-bold text-slate-900 dark:text-white">
            {t('menu.appearance')}
          </div>
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {(
              [
                ['system', t('menu.themeSystem'), Monitor],
                ['light', t('menu.themeLight'), Sun],
                ['dark', t('menu.themeDark'), Moon],
              ] as const
            ).map(([mode, label, Icon]) => (
              <button
                key={mode}
                onClick={() =>
                  void updateSettings({ theme: mode, dark_mode: mode === 'dark' })
                }
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                  activeTheme === mode
                    ? 'bg-white text-teal-900 shadow-sm dark:bg-slate-900 dark:text-teal-300'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* WhatsApp Initials */}
        <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <Shield className="h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {t('menu.waInitials')}
              </div>
              <div className="text-xs text-slate-500">{t('menu.waInitialsSub')}</div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.whatsapp_initials_only}
            onChange={(e) => void updateSettings({ whatsapp_initials_only: e.target.checked })}
            className="h-5 w-5 accent-teal-600"
          />
        </label>
      </div>

      {/* Optional Offline OCR Pack */}
      <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <ScanText className="h-4 w-4 text-teal-600" />
          {t('menu.ocrTitle')}
        </div>
        <div className="flex items-center justify-between gap-2">
          <span
            className={`text-xs font-semibold ${
              settings.ocr_pack_cached
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-500'
            }`}
          >
            {settings.ocr_pack_cached ? t('menu.ocrCached') : t('menu.ocrNotCached')}
          </span>
          <button
            disabled={ocrLoading || !online}
            onClick={() => void handleWarmOcr()}
            className="rounded-xl border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 disabled:opacity-50 dark:border-teal-800 dark:bg-teal-950 dark:text-teal-200"
          >
            {ocrLoading
              ? '…'
              : settings.ocr_pack_cached
                ? t('menu.ocrReverify')
                : t('menu.ocrDownload')}
          </button>
        </div>
        {ocrMsg && <p className="text-[11px] text-teal-700 dark:text-teal-300">{ocrMsg}</p>}
      </div>

      {/* Backup Export + Restore Import */}
      <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Download className="h-4 w-4 text-sky-600" />
            {t('menu.backupTitle')}
          </div>
          {backupOverdue && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
              {t('menu.backupDue')}
            </span>
          )}
        </div>
        <p className="text-xs text-slate-500">
          {t('menu.backupSub')}
          {settings.last_backup_at ? ` (${formatDateTime(settings.last_backup_at)})` : ''}
        </p>
        <input
          ref={importRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => void handleImportFile(e)}
        />
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => {
              void exportBackupJson({ includePhotos: false }).then(() =>
                notify('Backup JSON downloaded', 'success')
              );
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2.5 text-xs font-semibold text-white dark:bg-sky-700"
          >
            <Download className="h-4 w-4" />
            {t('menu.backupExport')}
          </button>
          <button
            onClick={() => importRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <Upload className="h-4 w-4" />
            {t('menu.backupImport')}
          </button>
        </div>
        <button
          onClick={() => {
            void exportBackupJson({ includePhotos: true }).then(() =>
              notify('Full backup with photos downloaded', 'success')
            );
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 py-2 text-xs font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-200"
        >
          <Download className="h-3.5 w-3.5" />
          Export Backup WITH Photos (larger file)
        </button>
      </div>

      {/* Local PIN Lock & Auto-Lock */}
      <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <Lock className="h-4 w-4 text-teal-600" />
          App PIN Lock
        </div>
        <p className="text-xs text-slate-500">
          Optional 4–6 digit PIN to lock the screen on shared ward phones. Stored locally as a SHA-256 hash.
        </p>
        {settings.pin_hash ? (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={settings.auto_lock_minutes || 5}
              onChange={(e) =>
                void updateSettings({ auto_lock_minutes: Number(e.target.value) })
              }
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value={1}>Auto-lock: 1 min</option>
              <option value={5}>Auto-lock: 5 min</option>
              <option value={15}>Auto-lock: 15 min</option>
            </select>
            <button
              onClick={async () => {
                await updateSettings({ pin_hash: null });
                notify('PIN lock removed', 'info');
              }}
              className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
            >
              Remove PIN
            </button>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setPinError(null);
              if (!isValidPin(pinDraft)) {
                setPinError('Enter 4 to 6 digits.');
                return;
              }
              const h = await hashPin(pinDraft);
              await updateSettings({ pin_hash: h });
              setPinDraft('');
              notify('PIN lock enabled', 'success');
            }}
            className="flex gap-2"
          >
            <input
              type="password"
              inputMode="numeric"
              dir="ltr"
              maxLength={6}
              value={pinDraft}
              onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, ''))}
              placeholder="4–6 digit PIN"
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="submit"
              className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white"
            >
              Set PIN
            </button>
          </form>
        )}
        {pinError && <p className="text-xs text-rose-600">{pinError}</p>}
      </div>

      {/* Admin User Management */}
      {isAdmin && (
        <div className="space-y-3 rounded-2xl border border-teal-200 bg-white p-4 shadow-sm dark:border-teal-900 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Users className="h-4 w-4 text-teal-600" />
            {t('menu.adminUsers')}
          </div>

          <div className="space-y-1.5">
            {profiles.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800"
              >
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {p.display_name}
                  </span>{' '}
                  <span dir="ltr" className="font-mono text-slate-500">
                    @{p.username}
                  </span>
                  <span className="ms-1.5 rounded bg-white px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                    {p.role}
                  </span>
                </div>
                {p.id !== user?.id && (
                  <button
                    onClick={() => void adminToggleUserActive(p.id)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                      p.active ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {p.active ? 'Disable' : 'Enable'}
                  </button>
                )}
              </div>
            ))}
          </div>

          <form
            onSubmit={handleCreateUser}
            className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <UserPlus className="h-3.5 w-3.5" /> Add Resident Account
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                dir="ltr"
                autoCapitalize="none"
                value={newUser}
                onChange={(e) => setNewUser(e.target.value)}
                placeholder="username (dr.mona)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                required
                value={newDisplay}
                onChange={(e) => setNewDisplay(e.target.value)}
                placeholder="Dr. Mona Adel"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div className="flex gap-2">
              <input
                required
                minLength={6}
                type="password"
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                placeholder="Password (min 6 chars)"
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="resident">Resident</option>
                <option value="viewer">Consultant (View)</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            {adminErr && <p className="text-xs text-rose-600">{adminErr}</p>}
            <button
              type="submit"
              className="w-full rounded-xl bg-teal-700 py-2 text-xs font-bold text-white"
            >
              Create Account
            </button>
          </form>
        </div>
      )}

      {/* PWA Install & Update Check */}
      <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-600 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <Smartphone className="h-4 w-4 text-teal-600" />
          {t('menu.installTitle')}
        </div>
        {pwa?.installed ? (
          <p className="font-semibold text-emerald-700 dark:text-emerald-400">
            {t('menu.installDone')}
          </p>
        ) : (
          <>
            {pwa?.installAvailable && (
              <button
                onClick={() => void pwa.promptInstall()}
                className="w-full rounded-xl bg-teal-700 py-2.5 text-xs font-bold text-white"
              >
                {t('menu.installBtn')}
              </button>
            )}
            <p>{t('menu.installAndroid')}</p>
            <p>{t('menu.installIos')}</p>
          </>
        )}
        {pwa && (
          <div className="flex items-center justify-between border-t border-slate-100 pt-2 dark:border-slate-800">
            <button
              onClick={async () => {
                const res = await pwa.checkForUpdates();
                setUpdateMsg(
                  res === 'found'
                    ? t('pwa.updateReady')
                    : res === 'offline'
                      ? t('common.offline')
                      : 'Up to date'
                );
              }}
              className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
            >
              {t('menu.checkUpdates')}
            </button>
            {updateMsg && <span className="text-[11px] text-slate-500">{updateMsg}</span>}
          </div>
        )}
      </div>

      {settings.mode === 'demo' && (
        <button
          onClick={() => void resetDemoData()}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {t('menu.resetDemo')}
        </button>
      )}

    </div>
  );
}

import { useEffect, useState } from 'react';
import { AppShell, type MainTab } from './components/AppShell';
import { BoardView } from './components/BoardView';
import { CalculatorsPanel } from './components/CalculatorsModal';
import { HistoryView } from './components/HistoryView';
import { LoginScreen } from './components/LoginScreen';
import { MenuView } from './components/MenuView';
import { NewPatientModal } from './components/NewPatientModal';
import { PatientDetailView } from './components/PatientDetailView';
import { PinLockScreen } from './components/PinLockScreen';
import { TasksView } from './components/TasksView';
import { ToastStack } from './components/Toast';
import { UpdateBanner } from './components/UpdateBanner';
import { AppProvider, useApp } from './context/AppContext';
import { useI18n } from './i18n/I18nContext';
import { usePwaLifecycle } from './lib/pwa';

function AppRouter() {
  const { ready, user, settings, forceLogout } = useApp();
  const { t } = useI18n();
  const pwa = usePwaLifecycle();
  const [tab, setTab] = useState<MainTab>('board');
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [showNewPatient, setShowNewPatient] = useState(false);
  const [pinLocked, setPinLocked] = useState(true);

  // Auto-lock after configured inactivity when a PIN is set
  useEffect(() => {
    if (!user || !settings.pin_hash) {
      setPinLocked(false);
      return;
    }
    const mins = Math.max(1, settings.auto_lock_minutes || 5);
    let timer = window.setTimeout(() => setPinLocked(true), mins * 60_000);
    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setPinLocked(true), mins * 60_000);
    };
    window.addEventListener('pointerdown', resetTimer);
    window.addEventListener('keydown', resetTimer);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', resetTimer);
      window.removeEventListener('keydown', resetTimer);
    };
  }, [settings.auto_lock_minutes, settings.pin_hash, user]);

  // Hash-based navigation so phone back button works & GitHub Pages never 404s
  useEffect(() => {
    const syncFromHash = () => {
      const h = window.location.hash.replace(/^#\/?/, '');
      if (h.startsWith('patient/')) {
        setSelectedPatientId(h.slice('patient/'.length));
      } else {
        setSelectedPatientId(null);
        if (h === 'tasks' || h === 'calcs' || h === 'history' || h === 'menu' || h === 'board') {
          setTab(h);
        }
      }
    };
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  const openPatient = (id: string) => {
    setSelectedPatientId(id);
    window.location.hash = `#/patient/${id}`;
    window.scrollTo({ top: 0 });
  };

  const closePatient = () => {
    setSelectedPatientId(null);
    window.location.hash = `#/${tab}`;
  };

  const handleTabChange = (next: MainTab) => {
    setSelectedPatientId(null);
    setTab(next);
    window.location.hash = `#/${next}`;
    window.scrollTo({ top: 0 });
  };

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-medium text-slate-500 dark:bg-slate-950">
        {t('common.loading')}
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <ToastStack />
        {pwa.updateReady && (
          <UpdateBanner onReload={pwa.applyUpdate} onLater={pwa.dismissUpdate} />
        )}
        <LoginScreen />
      </>
    );
  }

  return (
    <>
      <ToastStack />
      {settings.pin_hash && pinLocked && (
        <PinLockScreen
          pinHash={settings.pin_hash}
          userName={user.display_name}
          onUnlock={() => setPinLocked(false)}
          onSignOut={() => void forceLogout()}
        />
      )}
      {pwa.updateReady && (
        <UpdateBanner onReload={pwa.applyUpdate} onLater={pwa.dismissUpdate} />
      )}
      <AppShell activeTab={tab} onTabChange={handleTabChange}>
        {selectedPatientId ? (
          <PatientDetailView patientId={selectedPatientId} onBack={closePatient} />
        ) : tab === 'board' ? (
          <BoardView
            onOpenPatient={openPatient}
            onOpenNewPatient={() => setShowNewPatient(true)}
          />
        ) : tab === 'tasks' ? (
          <TasksView onOpenPatient={openPatient} />
        ) : tab === 'calcs' ? (
          <div className="pb-24">
            <CalculatorsPanel embedded />
          </div>
        ) : tab === 'history' ? (
          <HistoryView onOpenPatient={openPatient} />
        ) : (
          <MenuView pwa={pwa} />
        )}
      </AppShell>

      {showNewPatient && (
        <NewPatientModal
          onClose={() => setShowNewPatient(false)}
          onCreated={(id) => {
            setShowNewPatient(false);
            openPatient(id);
          }}
        />
      )}
    </>
  );
}

export function App() {
  return (
    <AppProvider>
      <AppRouter />
    </AppProvider>
  );
}

export default App;

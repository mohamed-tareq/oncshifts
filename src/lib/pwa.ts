import { useEffect, useState } from 'react';

export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  const ios = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return (
    ios ||
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches)
  );
}

/**
 * Tracks Chromium's beforeinstallprompt + service-worker update readiness.
 * Never reloads the page automatically behind a doctor's back during handover!
 */
export function usePwaLifecycle() {
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(() => isStandaloneDisplay());
  const [updateWaiting, setUpdateWaiting] = useState<ServiceWorkerRegistration | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallEvent(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    let cancelled = false;

    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (!reg || cancelled) return;
        if (reg.waiting && navigator.serviceWorker.controller) {
          setUpdateWaiting(reg);
        }
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller && !cancelled) {
              setUpdateWaiting(reg);
            }
          });
        });
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, []);

  const promptInstall = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!installEvent) return 'unavailable';
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === 'accepted') {
      setInstalled(true);
      setInstallEvent(null);
    }
    return choice.outcome;
  };

  const applyUpdate = () => {
    if (!updateWaiting?.waiting) {
      window.location.reload();
      return;
    }
    let reloaded = false;
    const reloadOnce = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', reloadOnce, { once: true });
    updateWaiting.waiting.postMessage({ type: 'SKIP_WAITING' });
    window.setTimeout(reloadOnce, 2000);
  };

  const checkForUpdates = async (): Promise<'found' | 'latest' | 'offline' | 'unsupported'> => {
    if (!('serviceWorker' in navigator)) return 'unsupported';
    if (!navigator.onLine) return 'offline';
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return 'unsupported';
    try {
      await reg.update();
    } catch {
      return navigator.onLine ? 'latest' : 'offline';
    }
    if (reg.waiting && navigator.serviceWorker.controller) {
      setUpdateWaiting(reg);
      return 'found';
    }
    return 'latest';
  };

  return {
    installAvailable: Boolean(installEvent),
    installed,
    updateReady: Boolean(updateWaiting),
    dismissUpdate: () => setUpdateWaiting(null),
    promptInstall,
    applyUpdate,
    checkForUpdates,
  };
}

'use client';
import { useEffect, useState } from 'react';
interface BeforeInstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>; }
export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const updateOnline = () => setIsOnline(navigator.onLine);
    updateOnline();
    if (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as unknown as { standalone?: boolean }).standalone === true) queueMicrotask(() => setIsInstalled(true));
    const win = window as unknown as {
      kovaDesktop?: unknown;
      KovaAndroidBackground?: unknown;
      Capacitor?: { isNativePlatform?: () => boolean };
    };
    const isNativeShell = Boolean(
      win.kovaDesktop || win.KovaAndroidBackground || win.Capacitor?.isNativePlatform?.(),
    );
    if ('serviceWorker' in navigator && !isNativeShell) {
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => undefined);
    }
    const onBefore = (e: Event) => { e.preventDefault(); setDeferredPrompt(e as BeforeInstallPromptEvent); };
    const onInst = () => { setIsInstalled(true); setDeferredPrompt(null); };
    window.addEventListener('beforeinstallprompt', onBefore); window.addEventListener('appinstalled', onInst);
    window.addEventListener('online', updateOnline); window.addEventListener('offline', updateOnline);
    return () => { window.removeEventListener('beforeinstallprompt', onBefore); window.removeEventListener('appinstalled', onInst); window.removeEventListener('online', updateOnline); window.removeEventListener('offline', updateOnline); };
  }, []);
  const promptInstall = async () => { if (!deferredPrompt) return false; await deferredPrompt.prompt(); const { outcome } = await deferredPrompt.userChoice; if (outcome === 'accepted') setIsInstalled(true); setDeferredPrompt(null); return outcome === 'accepted'; };
  return { canInstall: Boolean(deferredPrompt) && !isInstalled, isInstalled, isOnline, promptInstall };
}

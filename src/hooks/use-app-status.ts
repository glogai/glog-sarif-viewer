import { useEffect, useState } from 'react';
import { toast } from '@/hooks/use-toast';

/** Chromium's install prompt event, which TypeScript's DOM types do not include. */
export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * Whether the app is online, installed as a PWA, and can be installed now. Going offline or back
 * online, and finishing an install, each say so in a toast.
 */
export const useAppStatus = () => {
  const [isOffline, setIsOffline] = useState(() => !navigator.onLine);
  const [isInstalled, setIsInstalled] = useState(() => window.matchMedia('(display-mode: standalone)').matches);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const onOnline = () => {
      setIsOffline(false);
      toast({ title: "You're back online", description: 'Network connection restored.' });
    };
    const onOffline = () => {
      setIsOffline(true);
      toast({ title: "You're offline", description: 'App will continue to work with local files.' });
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      toast({ title: 'App installed', description: 'Glog.AI SARIF is now installed on your device.' });
    };
    // Keep the browser's own banner from showing; the header offers the install instead.
    const onInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('appinstalled', onInstalled);
    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('appinstalled', onInstalled);
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
    };
  }, []);

  /** Show the browser's install prompt; a prompt can be used once. */
  const install = async () => {
    if (!installPrompt) {
      toast({
        title: 'Installation not available',
        description: "Your browser doesn't support PWA installation or the app is already installed.",
      });
      return;
    }
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      toast({ title: 'Installing...', description: 'Glog.AI SARIF is being installed on your device.' });
    }
    setInstallPrompt(null);
  };

  return { isOffline, isInstalled, canInstall: installPrompt !== null, install };
};

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export interface PwaInstallState {
  canInstall: boolean;
  isStandalone: boolean;
  isIosSafari: boolean;
}

export interface PwaRegistrationOutcome {
  registered: boolean;
  skippedReason?: 'unsupported' | 'insecure_context' | 'failed';
}

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
let installListenerInitialized = false;
const installListeners = new Set<() => void>();

function notifyInstallListeners(): void {
  for (const listener of installListeners) {
    try {
      listener();
    } catch {
      // Ignore listener errors
    }
  }
}

export function isBrowserOnline(): boolean {
  if (typeof navigator === 'undefined') {
    return true;
  }
  return navigator.onLine !== false;
}

export function subscribeNetworkStatus(
  listener: (online: boolean) => void,
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  const onOnline = () => listener(true);
  const onOffline = () => listener(false);
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  return () => {
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', onOffline);
  };
}

export function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const mqStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const navStandalone =
    typeof navigator !== 'undefined' &&
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return mqStandalone || navStandalone;
}

export function isIosSafariBrowser(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  const ua = navigator.userAgent || '';
  const isIos = /iphone|ipad|ipod/i.test(ua);
  const isSafari = /safari/i.test(ua) && !/crios|fxios|edgios|chrome/i.test(ua);
  return isIos && isSafari;
}

export function initPwaInstallListener(): void {
  if (installListenerInitialized || typeof window === 'undefined') {
    return;
  }
  installListenerInitialized = true;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event as BeforeInstallPromptEvent;
    notifyInstallListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    notifyInstallListeners();
  });
}

export function getPwaInstallState(): PwaInstallState {
  const isStandalone = isRunningStandalone();
  return {
    canInstall: !isStandalone && deferredInstallPrompt !== null,
    isStandalone,
    isIosSafari: !isStandalone && isIosSafariBrowser(),
  };
}

export function subscribePwaInstallState(listener: () => void): () => void {
  initPwaInstallListener();
  installListeners.add(listener);
  return () => {
    installListeners.delete(listener);
  };
}

export async function triggerPwaInstallAsync(): Promise<
  'accepted' | 'dismissed' | 'unavailable'
> {
  if (!deferredInstallPrompt) {
    return 'unavailable';
  }
  try {
    await deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    notifyInstallListeners();
    return choice.outcome;
  } catch {
    return 'unavailable';
  }
}

export function isEligibleForServiceWorker(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  if (!('serviceWorker' in navigator)) {
    return false;
  }
  const { protocol, hostname } = window.location;
  if (protocol === 'https:') {
    return true;
  }
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

export async function registerPwaServiceWorkerAsync(): Promise<PwaRegistrationOutcome> {
  initPwaInstallListener();
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { registered: false, skippedReason: 'unsupported' };
  }
  if (!('serviceWorker' in navigator)) {
    return { registered: false, skippedReason: 'unsupported' };
  }
  if (!isEligibleForServiceWorker()) {
    return { registered: false, skippedReason: 'insecure_context' };
  }

  try {
    await navigator.serviceWorker.register('./sw.js', { scope: './' });
    return { registered: true };
  } catch {
    // Preview sandboxes or restricted origins may block SW registration; never throw
    return { registered: false, skippedReason: 'failed' };
  }
}

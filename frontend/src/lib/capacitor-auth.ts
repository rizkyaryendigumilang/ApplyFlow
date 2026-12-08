import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { App as CapacitorApp } from '@capacitor/app';
import { parseAuthUrlAction, type AuthUrlAction } from './auth-url.ts';

export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function openExternalAuthUrl(url: string): Promise<void> {
  if (isNativePlatform()) {
    await Browser.open({ url, presentationStyle: 'popover' });
    return;
  }
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export async function closeExternalAuthBrowser(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await Browser.close();
  } catch {
    // ignore if browser overlay is already closed
  }
}

export function registerCapacitorDeepLinkHandler(
  onAction: (action: AuthUrlAction) => void
): () => void {
  if (!isNativePlatform()) {
    return () => {};
  }

  let removed = false;
  let listenerHandle: { remove: () => Promise<void> } | null = null;

  const dispatchUrl = (url?: string | null) => {
    if (!url || removed) return;
    void closeExternalAuthBrowser();
    const action = parseAuthUrlAction(url);
    if (!action) return;
    if (action.type === 'gmail_oauth' && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('applyflow-gmail-oauth-callback', { detail: action }));
    }
    onAction(action);
  };

  void CapacitorApp.getLaunchUrl()
    .then((launch) => dispatchUrl(launch?.url))
    .catch(() => {});

  void CapacitorApp.addListener('appUrlOpen', ({ url }) => dispatchUrl(url))
    .then((handle) => {
      if (removed) {
        void handle.remove();
      } else {
        listenerHandle = handle;
      }
    })
    .catch(() => {});

  return () => {
    removed = true;
    if (listenerHandle) {
      void listenerHandle.remove().catch(() => {});
    }
  };
}

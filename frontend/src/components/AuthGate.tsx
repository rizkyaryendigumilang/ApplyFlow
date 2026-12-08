import { useEffect, useState, type ReactNode } from 'react';
import {
  clearSession,
  enterLocalMode,
  isLocalModeActive,
  pb,
} from '../lib/pocketbase';
import { AuthScreen } from './AuthScreen';

export function AuthGate({ children }: { children: ReactNode }) {
  const [authenticated, setAuthenticated] = useState(pb.authStore.isValid);
  const [localMode, setLocalMode] = useState(isLocalModeActive);

  useEffect(() => {
    const unsub = pb.authStore.onChange(() => {
      setAuthenticated(pb.authStore.isValid);
      setLocalMode(isLocalModeActive());
    }, true);

    const onCleared = () => {
      setLocalMode(false);
      setAuthenticated(false);
    };

    window.addEventListener('junction-session-cleared', onCleared);

    // Validate persisted Cloud JWT against live PocketBase on boot
    if (pb.authStore.isValid && pb.authStore.token) {
      void pb
        .collection('users')
        .authRefresh({ requestKey: null })
        .catch((err: unknown) => {
          const status = (err as { status?: number })?.status;
          if (status === 401 || status === 403 || status === 404) {
            clearSession();
          }
        });
    }

    return () => {
      unsub();
      window.removeEventListener('junction-session-cleared', onCleared);
    };
  }, []);

  if (!authenticated && !localMode) {
    return (
      <AuthScreen
        onPreview={() => {
          enterLocalMode();
          setLocalMode(true);
        }}
      />
    );
  }
  return <div className="authenticated-shell">{children}</div>;
}

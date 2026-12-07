import { useEffect, useState, type ReactNode } from 'react';
import { pb } from '../lib/pocketbase';
import { AuthScreen } from './AuthScreen';

export function AuthGate({ children }: { children: ReactNode }) {
  const [authenticated, setAuthenticated] = useState(pb.authStore.isValid);
  const [preview, setPreview] = useState(false);

  useEffect(() => {
    const unsub = pb.authStore.onChange(() => setAuthenticated(pb.authStore.isValid), true);
    const onCleared = () => {
      setPreview(false);
      setAuthenticated(false);
    };
    window.addEventListener('junction-session-cleared', onCleared);
    return () => {
      unsub();
      window.removeEventListener('junction-session-cleared', onCleared);
    };
  }, []);
  if (!authenticated && !preview) return <AuthScreen onPreview={() => setPreview(true)} />;
  return <div className="authenticated-shell">{children}</div>;
}

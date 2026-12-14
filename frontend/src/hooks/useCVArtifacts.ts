import { useCallback, useEffect, useState } from 'react';
import { getActiveUserId, pb } from '../lib/pocketbase';
import type { CVArtifact } from '../lib/pb-types';

const EMPTY_CVS: CVArtifact[] = [];

let sharedScope: string | null = null;
let sharedCvs: CVArtifact[] = EMPTY_CVS;
let sharedCvError = '';
let inFlightCvFetch: Promise<void> | null = null;
const cvSubscribers = new Set<() => void>();

function notifyCvSubscribers() {
  cvSubscribers.forEach((fn) => fn());
}

export function useCVArtifacts() {
  const userId = getActiveUserId();
  const [, setTick] = useState(0);

  const scope = userId || 'guest';
  if (sharedScope !== scope) {
    sharedScope = scope;
    sharedCvs = EMPTY_CVS;
    sharedCvError = '';
    inFlightCvFetch = null;
  }

  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    cvSubscribers.add(bump);
    return () => {
      cvSubscribers.delete(bump);
    };
  }, []);

  const reload = useCallback(async () => {
    const uid = getActiveUserId();
    if (!uid) {
      sharedScope = 'guest';
      sharedCvs = EMPTY_CVS;
      sharedCvError = '';
      notifyCvSubscribers();
      return;
    }
    if (inFlightCvFetch) return inFlightCvFetch;

    inFlightCvFetch = (async () => {
      try {
        const records = await pb
          .collection<CVArtifact>('cv_artifacts')
          .getFullList({ sort: 'version', requestKey: null });
        if ((getActiveUserId() || 'guest') !== (uid || 'guest')) return;
        sharedCvs = records;
        sharedCvError = '';
      } catch (cause) {
        if ((getActiveUserId() || 'guest') !== (uid || 'guest')) return;
        sharedCvs = EMPTY_CVS;
        sharedCvError = cause instanceof Error ? cause.message : 'Could not load CVs';
      } finally {
        inFlightCvFetch = null;
        notifyCvSubscribers();
      }
    })();
    return inFlightCvFetch;
  }, []);

  useEffect(() => {
    void reload();
    if (typeof window === 'undefined') return;
    const handleRefresh = () => {
      void reload();
    };
    window.addEventListener('applyflow_cv_metrics_changed', handleRefresh);
    return () => {
      window.removeEventListener('applyflow_cv_metrics_changed', handleRefresh);
    };
  }, [userId, reload]);

  return { cvs: sharedCvs, error: sharedCvError, reload };
}

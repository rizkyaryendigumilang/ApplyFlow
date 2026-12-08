import { useEffect, useState } from 'react';
import { seedCVs } from '../lib/seed-data';
import { getActiveUserId, pb } from '../lib/pocketbase';
import type { CVArtifact } from '../lib/pb-types';

export function useCVArtifacts(){
  const userId = getActiveUserId();
  const [cvs, setCvs] = useState<CVArtifact[]>(userId ? [] : seedCVs);
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    if (!userId) {
      setCvs(seedCVs);
      setError('');
      return;
    }
    setCvs([]);
    pb.collection<CVArtifact>('cv_artifacts').getFullList({ sort: 'version', requestKey: null })
      .then((records) => {
        if (cancelled) return;
        setCvs(records);
        setError('');
      })
      .catch((cause) => {
        if (cancelled) return;
        setCvs([]);
        setError(cause instanceof Error ? cause.message : 'Could not load CVs');
      });
    return () => { cancelled = true; };
  }, [userId]);
  return { cvs, error };
}

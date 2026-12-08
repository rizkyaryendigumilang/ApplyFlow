import { useEffect, useState, useCallback } from 'react';
import { seedInterviews } from '../lib/seed-data';
import { pb, isOfflineMode, getActiveUserId } from '../lib/pocketbase';
import { readScopedJson, writeScopedJson } from '../lib/storage-scope';
import type { Interview } from '../lib/pb-types';

const STORAGE_KEY = 'career_crm_interviews';

function getScopedInterviews(userId?: string | null): Interview[] {
  const fallback = userId ? [] : [...seedInterviews];
  const parsed = readScopedJson<Interview[]>(STORAGE_KEY, fallback, undefined, userId);
  return Array.isArray(parsed) ? parsed : fallback;
}

export function useInterviews() {
  const userId = getActiveUserId();
  const [interviews, setInterviews] = useState<Interview[]>(() => {
    return getScopedInterviews(userId);
  });
  const [loading, setLoading] = useState(Boolean(userId));
  const [error, setError] = useState('');

  const fetchInterviews = useCallback(async () => {
    const activeUid = getActiveUserId();
    if (isOfflineMode() || !activeUid) {
      setInterviews(getScopedInterviews(null));
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const records = await pb.collection<Interview>('interviews').getFullList({
        sort: 'scheduledAt',
        requestKey: null,
      });
      setInterviews(records);
      writeScopedJson(STORAGE_KEY, records, undefined, activeUid);
      setError('');
    } catch (cause) {
      setInterviews(getScopedInterviews(activeUid));
      setError(cause instanceof Error ? cause.message : 'Could not load interviews');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setInterviews(getScopedInterviews(userId));
    fetchInterviews();
  }, [userId, fetchInterviews]);

  const addInterview = async (data: Omit<Interview, 'id'>): Promise<Interview> => {
    const activeUid = getActiveUserId();
    const tempId = `int-${Date.now()}`;
    const newInterview: Interview = {
      ...data,
      id: tempId,
      owner: activeUid || undefined,
    };
    const updated = [newInterview, ...interviews];
    setInterviews(updated);
    writeScopedJson(STORAGE_KEY, updated, undefined, activeUid);

    if (!isOfflineMode() && activeUid) {
      try {
        const created = await pb.collection<Interview>('interviews').create<Interview>({
          ...data,
          owner: activeUid,
        });
        const synced = updated.map((i) => (i.id === tempId ? created : i));
        setInterviews(synced);
        writeScopedJson(STORAGE_KEY, synced, undefined, activeUid);
        return created;
      } catch (cause) {
        console.warn('Saved interview to local cache (PocketBase offline):', cause);
      }
    }
    return newInterview;
  };

  const updateInterview = async (id: string, patch: Partial<Interview>): Promise<Interview> => {
    const activeUid = getActiveUserId();
    const updated = interviews.map((i) => (i.id === id ? { ...i, ...patch } : i));
    setInterviews(updated);
    writeScopedJson(STORAGE_KEY, updated, undefined, activeUid);

    if (!isOfflineMode() && activeUid) {
      try {
        const result = await pb.collection<Interview>('interviews').update<Interview>(id, patch);
        const synced = updated.map((i) => (i.id === id ? result : i));
        setInterviews(synced);
        writeScopedJson(STORAGE_KEY, synced, undefined, activeUid);
        return result;
      } catch (cause) {
        console.warn('Updated interview in local cache:', cause);
      }
    }
    const found = updated.find((i) => i.id === id);
    if (!found) throw new Error('Interview not found');
    return found;
  };

  return { interviews, loading, error, addInterview, updateInterview, refresh: fetchInterviews };
}

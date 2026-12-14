import { useEffect, useState, useCallback } from 'react';
import { pb, isOfflineMode, getActiveUserId } from '../lib/pocketbase';
import { readScopedJson, writeScopedJson } from '../lib/storage-scope';
import type { Interview } from '../lib/pb-types';

const STORAGE_KEY = 'career_crm_interviews';

function getScopedInterviews(userId?: string | null): Interview[] {
  const parsed = readScopedJson<Interview[]>(STORAGE_KEY, [], undefined, userId);
  return Array.isArray(parsed) ? parsed : [];
}

let sharedIntScope: string | null = null;
let sharedInterviews: Interview[] = [];
let sharedIntLoading = false;
let sharedIntError = '';
let inFlightIntFetch: Promise<void> | null = null;
const intSubscribers = new Set<() => void>();

function notifyIntSubscribers() {
  intSubscribers.forEach((fn) => fn());
}

function ensureSharedInterviews(userId?: string | null) {
  const nextScope = !isOfflineMode() && userId ? `user:${userId}` : 'guest';
  if (sharedIntScope !== nextScope) {
    sharedIntScope = nextScope;
    sharedInterviews = getScopedInterviews(nextScope === 'guest' ? null : userId);
    sharedIntLoading = Boolean(nextScope !== 'guest');
    sharedIntError = '';
    inFlightIntFetch = null;
  }
}

export function useInterviews() {
  const userId = getActiveUserId();
  const [, setTick] = useState(0);

  ensureSharedInterviews(userId);

  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    intSubscribers.add(bump);
    return () => {
      intSubscribers.delete(bump);
    };
  }, []);

  const fetchInterviews = useCallback(async () => {
    const activeUid = getActiveUserId();
    const scope = !isOfflineMode() && activeUid ? `user:${activeUid}` : 'guest';
    if (scope === 'guest' || !activeUid) {
      sharedIntScope = 'guest';
      sharedInterviews = getScopedInterviews(null);
      sharedIntLoading = false;
      sharedIntError = '';
      notifyIntSubscribers();
      return;
    }

    if (inFlightIntFetch) return inFlightIntFetch;

    sharedIntLoading = true;
    notifyIntSubscribers();

    inFlightIntFetch = (async () => {
      try {
        const records = await pb.collection<Interview>('interviews').getFullList({
          sort: 'scheduledAt',
          requestKey: null,
        });
        if ((!isOfflineMode() && getActiveUserId() ? `user:${getActiveUserId()}` : 'guest') !== scope) {
          return;
        }
        sharedInterviews = records;
        writeScopedJson(STORAGE_KEY, records, undefined, activeUid);
        sharedIntError = '';
      } catch (cause) {
        sharedInterviews = getScopedInterviews(activeUid);
        sharedIntError = cause instanceof Error ? cause.message : 'Could not load interviews';
      } finally {
        sharedIntLoading = false;
        inFlightIntFetch = null;
        notifyIntSubscribers();
      }
    })();

    return inFlightIntFetch;
  }, []);

  useEffect(() => {
    ensureSharedInterviews(userId);
    notifyIntSubscribers();
    void fetchInterviews();
  }, [userId, fetchInterviews]);

  const addInterview = useCallback(async (data: Omit<Interview, 'id'>): Promise<Interview> => {
    const activeUid = getActiveUserId();
    const tempId = `int-${Date.now()}`;
    const newInterview: Interview = {
      ...data,
      id: tempId,
      owner: activeUid || undefined,
    };
    const updated = [newInterview, ...sharedInterviews];
    sharedInterviews = updated;
    writeScopedJson(STORAGE_KEY, updated, undefined, activeUid);
    notifyIntSubscribers();

    if (!isOfflineMode() && activeUid) {
      try {
        const created = await pb.collection<Interview>('interviews').create<Interview>({
          ...data,
          owner: activeUid,
        });
        const synced = sharedInterviews.map((i) => (i.id === tempId ? created : i));
        sharedInterviews = synced;
        writeScopedJson(STORAGE_KEY, synced, undefined, activeUid);
        notifyIntSubscribers();
        return created;
      } catch (cause) {
        console.warn('Saved interview to local cache (PocketBase offline):', cause);
      }
    }
    return newInterview;
  }, []);

  const updateInterview = useCallback(async (id: string, patch: Partial<Interview>): Promise<Interview> => {
    const activeUid = getActiveUserId();
    const updated = sharedInterviews.map((i) => (i.id === id ? { ...i, ...patch } : i));
    sharedInterviews = updated;
    writeScopedJson(STORAGE_KEY, updated, undefined, activeUid);
    notifyIntSubscribers();

    if (!isOfflineMode() && activeUid && !id.startsWith('int-')) {
      try {
        const result = await pb.collection<Interview>('interviews').update<Interview>(id, patch);
        const synced = sharedInterviews.map((i) => (i.id === id ? result : i));
        sharedInterviews = synced;
        writeScopedJson(STORAGE_KEY, synced, undefined, activeUid);
        notifyIntSubscribers();
        return result;
      } catch (cause) {
        console.warn('Updated interview in local cache:', cause);
      }
    }
    const found = updated.find((i) => i.id === id);
    if (!found) throw new Error('Interview not found');
    return found;
  }, []);

  return {
    interviews: sharedInterviews,
    loading: sharedIntLoading,
    error: sharedIntError,
    addInterview,
    updateInterview,
    refresh: fetchInterviews,
  };
}

import { useEffect, useState } from 'react';
import type { Application, ApplicationDraft, Status } from '../lib/pb-types';
import { getActiveUserId, offline, pb } from '../lib/pocketbase';
import { readScopedJson, writeScopedJson } from '../lib/storage-scope';
import {
  applyRealtimeApplicationEvent,
  fetchAllApplicationsSequentially,
  type PageableCollection,
  type RealtimeAction,
} from './application-helpers.ts';

export {
  applyRealtimeApplicationEvent,
  fetchAllApplicationsSequentially,
  type PageableCollection,
  type RealtimeAction,
};

const clean = (value: string) => value.trim().slice(0, 160);
export const OFFLINE_APPLICATIONS_STORAGE_KEY = 'career_crm_mock_applications';

function getInitialOfflineApplications(): Application[] {
  const parsed = readScopedJson<Application[]>(OFFLINE_APPLICATIONS_STORAGE_KEY, [...offline.applications], undefined, null);
  return Array.isArray(parsed) ? parsed : [...offline.applications];
}

export function useApplications() {
  const userId = getActiveUserId();
  const [applications, setApplications] = useState<Application[]>(() => {
    return userId ? [] : getInitialOfflineApplications();
  });
  const [loading, setLoading] = useState(Boolean(userId));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!userId) {
      const cached = getInitialOfflineApplications();
      setApplications(cached);
      setLoading(false);
      setError('');
      return;
    }

    let cancelled = false;
    let unsubscribe: (() => Promise<void>) | null = null;
    setApplications([]);
    setLoading(true);
    setError('');

    const collection = pb.collection<Application>('applications');

    fetchAllApplicationsSequentially<Application>(collection, 200, () => cancelled)
      .then((records) => {
        if (!cancelled) setApplications(records);
      })
      .catch((cause) => {
        if (!cancelled) {
          setApplications([]);
          setError(cause instanceof Error ? cause.message : 'Could not load applications');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    collection
      .subscribe<Application>('*', (event) => {
        if (cancelled) return;
        setApplications((current) =>
          applyRealtimeApplicationEvent(current, event.action, event.record)
        );
      })
      .then((unsubFn) => {
        if (cancelled) {
          void unsubFn();
        } else {
          unsubscribe = unsubFn;
        }
      })
      .catch(() => {
        // Realtime SSE unavailable (e.g. offline/proxy); initial list still stands
      });

    return () => {
      cancelled = true;
      if (unsubscribe) {
        void unsubscribe().catch(() => {});
      }
    };
  }, [userId]);

  const updateStatus = async (id: string, status: Status) => {
    const previous = applications.find((application) => application.id === id)?.status;
    const nextList = applications.map((x) => (x.id === id ? { ...x, status } : x));
    setApplications(nextList);
    if (!userId) {
      writeScopedJson(OFFLINE_APPLICATIONS_STORAGE_KEY, nextList, undefined, null);
      return;
    }
    try {
      const updated = await pb.collection<Application>('applications').update(id, { status });
      setApplications((xs) => xs.map((x) => (x.id === id ? updated : x)));
      window.dispatchEvent(new CustomEvent('applyflow_cv_metrics_changed'));
    } catch (cause) {
      setApplications((xs) =>
        xs.map((x) => (x.id === id && previous ? { ...x, status: previous } : x))
      );
      throw cause;
    }
  };

  const update = async (id: string, patch: Partial<Application>) => {
    const previous = applications.find((a) => a.id === id);
    const nextList = applications.map((x) => (x.id === id ? { ...x, ...patch } : x));
    setApplications(nextList);
    if (!userId) {
      writeScopedJson(OFFLINE_APPLICATIONS_STORAGE_KEY, nextList, undefined, null);
      return (nextList.find((x) => x.id === id) || { ...patch, id }) as Application;
    }
    try {
      const updated = await pb.collection<Application>('applications').update(id, patch);
      setApplications((xs) => xs.map((x) => (x.id === id ? updated : x)));
      if (patch.status !== undefined || patch.cvArtifact !== undefined) {
        window.dispatchEvent(new CustomEvent('applyflow_cv_metrics_changed'));
      }
      return updated;
    } catch (cause) {
      if (previous) {
        setApplications((xs) => xs.map((x) => (x.id === id ? previous : x)));
      }
      throw cause;
    }
  };

  const add = async (a: ApplicationDraft): Promise<Application> => {
    const company = clean(a.company);
    const position = clean(a.position);
    if (!company || !position) throw new Error('Company and position are required');
    const draft = { ...a, company, position, owner: userId };
    if (!userId) {
      const local: Application = {
        ...draft,
        id: crypto.randomUUID().replace(/-/g, '').slice(0, 15),
      };
      const nextList = [local, ...applications];
      setApplications(nextList);
      writeScopedJson(OFFLINE_APPLICATIONS_STORAGE_KEY, nextList, undefined, null);
      return local;
    }
    const created = await pb.collection<Application>('applications').create(draft);
    setApplications((xs) => (xs.some((x) => x.id === created.id) ? xs : [created, ...xs]));
    window.dispatchEvent(new CustomEvent('applyflow_cv_metrics_changed'));
    return created;
  };

  const remove = async (id: string): Promise<void> => {
    const previousIndex = applications.findIndex((a) => a.id === id);
    const previousItem = previousIndex >= 0 ? applications[previousIndex] : undefined;
    const nextList = applications.filter((x) => x.id !== id);
    setApplications(nextList);

    if (!userId) {
      writeScopedJson(OFFLINE_APPLICATIONS_STORAGE_KEY, nextList, undefined, null);
      return;
    }

    try {
      await pb.collection<Application>('applications').delete(id);
      window.dispatchEvent(new CustomEvent('applyflow_cv_metrics_changed'));
    } catch (cause) {
      if (previousItem) {
        setApplications((xs) => {
          if (xs.some((x) => x.id === id)) return xs;
          const restored = [...xs];
          restored.splice(Math.min(previousIndex, restored.length), 0, previousItem);
          return restored;
        });
      }
      throw cause;
    }
  };

  return { applications, loading, error, updateStatus, update, add, remove };
}

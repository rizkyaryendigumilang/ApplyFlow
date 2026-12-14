import { useState, useEffect, useCallback } from 'react';
import {
  parseJobUrlHeuristics,
  parseBatchJobUrls,
  type ExtractedJobLink,
  type JobPlatform,
} from '../lib/job-scout-engine.ts';
import {
  getCurrentBrowserUserId,
  readScopedJson,
  writeScopedJson,
} from '../lib/storage-scope.ts';
import { getActiveUserId } from '../lib/pocketbase.ts';

export const SCRAPED_JOBS_STORAGE_KEY = 'applyflow_scraped_jobs_v1';

export interface ScrapedJob {
  id: string;
  url: string;
  title: string;
  company: string;
  platform: JobPlatform;
  domain: string;
  createdAt: string;
  isSavedToPipeline?: boolean;
  notes?: string;
}

export function loadStoredScrapedJobs(storage?: Storage): ScrapedJob[] {
  const store = storage || (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return [];

  const uid = storage ? null : getCurrentBrowserUserId();
  const scoped = readScopedJson<ScrapedJob[] | null>(SCRAPED_JOBS_STORAGE_KEY, null, store, uid);
  if (Array.isArray(scoped)) return scoped;

  // Allow explicit custom test storage instances passed by unit tests using bare key
  if (storage) {
    try {
      const raw = store.getItem(SCRAPED_JOBS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Graceful fallback
    }
  }
  return [];
}

export function saveStoredScrapedJobs(jobs: ScrapedJob[], storage?: Storage): void {
  const store = storage || (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return;

  const uid = storage ? null : getCurrentBrowserUserId();
  writeScopedJson(SCRAPED_JOBS_STORAGE_KEY, jobs, store, uid);
}

export function addScrapedJobItem(
  existingJobs: ScrapedJob[],
  url: string,
  customTitle?: string,
  customCompany?: string
): { next: ScrapedJob[]; added: ScrapedJob | null } {
  const cleanUrl = url.trim();
  if (!cleanUrl) return { next: existingJobs, added: null };

  const parsed = parseJobUrlHeuristics(cleanUrl);
  if (!parsed.isValid) return { next: existingJobs, added: null };

  // Check if URL already exists
  const normalizedKey = cleanUrl.toLowerCase().replace(/\/+$/, '');
  const isDuplicate = existingJobs.some(
    (j) => j.url.toLowerCase().replace(/\/+$/, '') === normalizedKey
  );

  if (isDuplicate) {
    return { next: existingJobs, added: null };
  }

  const platformName = parsed.platform !== 'Other' ? parsed.platform : (parsed.domain || 'Portal');
  const newJob: ScrapedJob = {
    id: `scraped_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    url: cleanUrl,
    title: customTitle?.trim() || parsed.suggestedTitle || `Lowongan di ${parsed.suggestedCompany || platformName}`,
    company: customCompany?.trim() || parsed.suggestedCompany || (parsed.platform !== 'Other' ? parsed.platform : parsed.domain),
    platform: parsed.platform,
    domain: parsed.domain || 'web',
    createdAt: new Date().toISOString(),
    isSavedToPipeline: false,
  };

  const next = [newJob, ...existingJobs];
  return { next, added: newJob };
}

export function addBatchScrapedJobItems(
  existingJobs: ScrapedJob[],
  rawText: string
): { next: ScrapedJob[]; added: ScrapedJob[] } {
  const extracted = parseBatchJobUrls(rawText);
  if (extracted.length === 0) {
    return { next: existingJobs, added: [] };
  }

  const existingKeys = new Set(
    existingJobs.map((j) => j.url.toLowerCase().replace(/\/+$/, ''))
  );

  const newJobs: ScrapedJob[] = [];
  for (const item of extracted) {
    const key = item.url.toLowerCase().replace(/\/+$/, '');
    if (!existingKeys.has(key)) {
      existingKeys.add(key);
      newJobs.push({
        ...item,
        isSavedToPipeline: false,
      });
    }
  }

  const next = [...newJobs, ...existingJobs];
  return { next, added: newJobs };
}

export function removeScrapedJobItem(existingJobs: ScrapedJob[], id: string): ScrapedJob[] {
  return existingJobs.filter((j) => j.id !== id);
}

export function markScrapedJobAsSavedItem(existingJobs: ScrapedJob[], id: string): ScrapedJob[] {
  return existingJobs.map((j) => (j.id === id ? { ...j, isSavedToPipeline: true } : j));
}

type ScrapedJobRecordLike = {
  id: string;
  url?: string;
  title?: string;
  company?: string;
  platform?: string;
  domain?: string;
  notes?: string;
  isSavedToPipeline?: boolean;
  created?: string;
};

function mapRecordToScrapedJob(r: ScrapedJobRecordLike): ScrapedJob {
  return {
    id: r.id,
    url: String(r.url || ''),
    title: String(r.title || 'Lowongan Kerja'),
    company: String(r.company || ''),
    platform: (r.platform || 'Other') as JobPlatform,
    domain: String(r.domain || ''),
    createdAt: r.created || new Date().toISOString(),
    isSavedToPipeline: Boolean(r.isSavedToPipeline),
    notes: String(r.notes || ''),
  };
}

async function getAuthedPb() {
  if (typeof window === 'undefined') return null;
  const { pb, isOfflineMode } = await import('../lib/pocketbase');
  if (isOfflineMode() || !pb.authStore.isValid || !pb.authStore.model?.id) return null;
  return { pb, ownerId: pb.authStore.model.id };
}

export function useScrapedJobs() {
  const userId = getActiveUserId();
  const [scrapedJobs, setScrapedJobs] = useState<ScrapedJob[]>(loadStoredScrapedJobs);

  const persistJobs = useCallback((nextJobs: ScrapedJob[]) => {
    setScrapedJobs(nextJobs);
    saveStoredScrapedJobs(nextJobs);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('applyflow_scraped_jobs_changed'));
    }
  }, []);

  const syncCreateJobs = useCallback(async (items: ScrapedJob[]) => {
    if (items.length === 0) return;
    try {
      const ctx = await getAuthedPb();
      if (!ctx) return;
      for (const item of items) {
        try {
          const rec = await ctx.pb.collection('scraped_jobs').create<ScrapedJobRecordLike>(
            {
              owner: ctx.ownerId,
              url: item.url,
              title: item.title,
              company: item.company || '',
              platform: item.platform,
              domain: item.domain || '',
              notes: item.notes || '',
              isSavedToPipeline: Boolean(item.isSavedToPipeline),
            },
            { requestKey: null }
          );
          const mapped = mapRecordToScrapedJob(rec);
          setScrapedJobs((prev) => {
            const next = prev.map((j) => (j.url === item.url ? mapped : j));
            saveStoredScrapedJobs(next);
            return next;
          });
        } catch {
          // Unique constraint or offline fallback keeps local entry intact
        }
      }
    } catch {
      // Offline mode uses localStorage
    }
  }, []);

  const addSingleJob = useCallback(
    (url: string, customTitle?: string, customCompany?: string) => {
      const { next, added } = addScrapedJobItem(scrapedJobs, url, customTitle, customCompany);
      if (added) {
        persistJobs(next);
        void syncCreateJobs([added]);
      }
      return added;
    },
    [scrapedJobs, persistJobs, syncCreateJobs]
  );

  const addBatchJobs = useCallback(
    (rawText: string) => {
      const { next, added } = addBatchScrapedJobItems(scrapedJobs, rawText);
      if (added.length > 0) {
        persistJobs(next);
        void syncCreateJobs(added);
      }
      return added;
    },
    [scrapedJobs, persistJobs, syncCreateJobs]
  );

  const removeJob = useCallback(
    (id: string) => {
      const target = scrapedJobs.find((j) => j.id === id);
      const next = removeScrapedJobItem(scrapedJobs, id);
      persistJobs(next);
      void (async () => {
        try {
          const ctx = await getAuthedPb();
          if (!ctx) return;
          let recordId = id.startsWith('scout_') || id.startsWith('scraped_') ? '' : id;
          if (!recordId && target?.url) {
            const found = await ctx.pb.collection('scraped_jobs').getList<ScrapedJobRecordLike>(1, 1, {
              filter: ctx.pb.filter('url = {:url}', { url: target.url }),
              requestKey: null,
            });
            recordId = found.items[0]?.id || '';
          }
          if (recordId) {
            await ctx.pb.collection('scraped_jobs').delete(recordId, { requestKey: null });
          }
        } catch {
          // Offline mode deletes local cache only
        }
      })();
    },
    [scrapedJobs, persistJobs]
  );

  const markAsSaved = useCallback(
    (id: string) => {
      const target = scrapedJobs.find((j) => j.id === id);
      const next = markScrapedJobAsSavedItem(scrapedJobs, id);
      persistJobs(next);
      void (async () => {
        try {
          const ctx = await getAuthedPb();
          if (!ctx) return;
          let recordId = id.startsWith('scout_') || id.startsWith('scraped_') ? '' : id;
          if (!recordId && target?.url) {
            const found = await ctx.pb.collection('scraped_jobs').getList<ScrapedJobRecordLike>(1, 1, {
              filter: ctx.pb.filter('url = {:url}', { url: target.url }),
              requestKey: null,
            });
            recordId = found.items[0]?.id || '';
          }
          if (recordId) {
            await ctx.pb
              .collection('scraped_jobs')
              .update(recordId, { isSavedToPipeline: true }, { requestKey: null });
          }
        } catch {
          // Offline mode updates local cache only
        }
      })();
    },
    [scrapedJobs, persistJobs]
  );

  const clearAllJobs = useCallback(() => {
    persistJobs([]);
    void (async () => {
      try {
        const ctx = await getAuthedPb();
        if (!ctx) return;
        const rows = await ctx.pb.collection('scraped_jobs').getFullList<ScrapedJobRecordLike>({
          requestKey: null,
        });
        await Promise.allSettled(
          rows.map((r: ScrapedJobRecordLike) =>
            ctx.pb.collection('scraped_jobs').delete(r.id, { requestKey: null })
          )
        );
      } catch {
        // Offline mode clears local cache only
      }
    })();
  }, [persistJobs]);

  useEffect(() => {
    let cancelled = false;
    setScrapedJobs(loadStoredScrapedJobs());
    const loadFromPb = async () => {
      try {
        const ctx = await getAuthedPb();
        if (!ctx || cancelled) return;
        const rows = await ctx.pb.collection('scraped_jobs').getFullList<ScrapedJobRecordLike>({
          sort: '-created',
          requestKey: null,
        });
        if (cancelled) return;
        const mapped = rows.map(mapRecordToScrapedJob);
        setScrapedJobs(mapped);
        saveStoredScrapedJobs(mapped);
      } catch {
        // Fallback to scoped local cache only for current user
      }
    };
    void loadFromPb();

    const handleStorageChange = () => {
      setScrapedJobs(loadStoredScrapedJobs());
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('applyflow_scraped_jobs_changed', handleStorageChange);
      window.addEventListener('junction-session-cleared', handleStorageChange);
      window.addEventListener('storage', handleStorageChange);
      return () => {
        cancelled = true;
        window.removeEventListener('applyflow_scraped_jobs_changed', handleStorageChange);
        window.removeEventListener('junction-session-cleared', handleStorageChange);
        window.removeEventListener('storage', handleStorageChange);
      };
    }
    return () => {
      cancelled = true;
    };
  }, [userId]);

  return {
    scrapedJobs,
    addSingleJob,
    addBatchJobs,
    removeJob,
    markAsSaved,
    clearAllJobs,
  };
}

import { useCallback, useEffect, useState } from 'react';
import { getActiveUserId, isOfflineMode, pb } from '../lib/pocketbase';
import { readScopedJson, writeScopedJson } from '../lib/storage-scope';
import type { CVArtifact } from '../lib/pb-types';

const EMPTY_CVS: CVArtifact[] = [];
const CV_STORAGE_KEY = 'applyflow_cv_artifacts_v1';

let sharedScope: string | null = null;
let sharedCvs: CVArtifact[] = EMPTY_CVS;
let sharedCvError = '';
let inFlightCvFetch: Promise<void> | null = null;
const cvSubscribers = new Set<() => void>();

function notifyCvSubscribers() {
  cvSubscribers.forEach((fn) => fn());
}

function readOfflineCvs(): CVArtifact[] {
  const stored = readScopedJson<CVArtifact[]>(CV_STORAGE_KEY, EMPTY_CVS, undefined, null);
  return Array.isArray(stored) ? stored : EMPTY_CVS;
}

export function useCVArtifacts() {
  const userId = getActiveUserId();
  const [, setTick] = useState(0);

  const scope = userId || 'guest';
  if (sharedScope !== scope) {
    sharedScope = scope;
    sharedCvs = userId ? EMPTY_CVS : readOfflineCvs();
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
      sharedCvs = readOfflineCvs();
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

  const saveCvArtifact = useCallback(
    async (data: Partial<CVArtifact> & { id?: string }): Promise<CVArtifact> => {
      const uid = getActiveUserId();
      if (isOfflineMode() || !uid) {
        const current = readOfflineCvs();
        let saved: CVArtifact;
        let nextList: CVArtifact[];
        if (data.id && current.some((c) => c.id === data.id)) {
          nextList = current.map((c) => {
            if (c.id === data.id) {
              saved = { ...c, ...data } as CVArtifact;
              return saved;
            }
            return data.isMaster ? { ...c, isMaster: false } : c;
          });
        } else {
          saved = {
            id: `cv-${Date.now()}`,
            version: data.version || `CV-v${current.length + 1}`,
            label: data.label || 'Master CV',
            applications: 0,
            responses: 0,
            offers: 0,
            targetRole: data.targetRole || '',
            isMaster: Boolean(data.isMaster),
            atsScore: data.atsScore,
            lastAtsAudit: data.lastAtsAudit,
            content: data.content,
            fileName: data.fileName,
          };
          const cleared = saved.isMaster
            ? current.map((c) => ({ ...c, isMaster: false }))
            : current;
          nextList = [...cleared, saved];
        }
        writeScopedJson(CV_STORAGE_KEY, nextList, undefined, null);
        sharedCvs = nextList;
        notifyCvSubscribers();
        return saved!;
      }

      let record: CVArtifact;
      if (data.id) {
        record = await pb.collection('cv_artifacts').update<CVArtifact>(data.id, data);
      } else {
        record = await pb.collection('cv_artifacts').create<CVArtifact>({
          owner: uid,
          version: data.version || `CV-${Date.now().toString(36)}`,
          label: data.label || 'Master CV',
          targetRole: data.targetRole || '',
          isMaster: Boolean(data.isMaster),
          atsScore: data.atsScore,
          lastAtsAudit: data.lastAtsAudit,
          content: data.content,
        });
      }
      await reload();
      return record;
    },
    [reload]
  );

  const uploadCvFile = useCallback(
    async (params: {
      file: File;
      version: string;
      label: string;
      targetRole?: string;
      isMaster?: boolean;
      extractedText?: string;
    }): Promise<CVArtifact> => {
      const uid = getActiveUserId();
      const contentObj = params.extractedText
        ? { extractedText: params.extractedText, summary: params.extractedText.slice(0, 400) }
        : undefined;

      if (isOfflineMode() || !uid) {
        return saveCvArtifact({
          version: params.version,
          label: params.label,
          targetRole: params.targetRole,
          isMaster: params.isMaster,
          fileName: params.file.name,
          content: contentObj,
        });
      }

      const formData = new FormData();
      formData.append('owner', uid);
      formData.append('version', params.version.trim() || `CV-${Date.now().toString(36)}`);
      formData.append('label', params.label.trim() || params.file.name.slice(0, 100));
      if (params.targetRole) formData.append('targetRole', params.targetRole.trim());
      formData.append('isMaster', params.isMaster ? 'true' : 'false');
      formData.append('file', params.file);
      formData.append('fileName', params.file.name.slice(0, 150));
      if (contentObj) formData.append('content', JSON.stringify(contentObj));

      const record = await pb.collection('cv_artifacts').create<CVArtifact>(formData);
      await reload();
      return record;
    },
    [reload, saveCvArtifact]
  );

  const deleteCvArtifact = useCallback(
    async (id: string) => {
      const uid = getActiveUserId();
      if (isOfflineMode() || !uid) {
        const nextList = readOfflineCvs().filter((c) => c.id !== id);
        writeScopedJson(CV_STORAGE_KEY, nextList, undefined, null);
        sharedCvs = nextList;
        notifyCvSubscribers();
        return;
      }
      await pb.collection('cv_artifacts').delete(id);
      await reload();
    },
    [reload]
  );

  const getCvFileUrl = useCallback((cv: CVArtifact): string => {
    if (!cv.file || isOfflineMode() || !pb.authStore.isValid) return '';
    try {
      return pb.files.getUrl(cv, cv.file);
    } catch {
      return '';
    }
  }, []);

  return {
    cvs: sharedCvs,
    error: sharedCvError,
    reload,
    saveCvArtifact,
    uploadCvFile,
    deleteCvArtifact,
    getCvFileUrl,
  };
}

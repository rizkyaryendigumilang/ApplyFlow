import { useState, useEffect, useCallback } from 'react';
import { pb, isOfflineMode, getActiveUserId } from '../lib/pocketbase';
import { readScopedJson, writeScopedJson } from '../lib/storage-scope';
import type { CandidateProfile } from '../lib/pb-types';
import { sanitizeUrl } from '../lib/utils';

const STORAGE_KEY = 'career_crm_candidate_profile';

const DEFAULT_PROFILE: CandidateProfile = {
  id: 'default-profile',
  fullName: '',
  headline: '',
  phone: '',
  location: '',
  linkedinUrl: '',
  githubUrl: '',
  portfolioUrl: '',
  targetRoles: [],
  skills: [],
  minSalary: 0,
  preferredModes: [],
  dealbreakers: [],
  experienceSummary: '',
  educationSummary: '',
  certifications: [],
  languages: [],
};

function defaultProfileForUser(userId?: string | null): CandidateProfile {
  const accountFallbackName =
    userId && pb.authStore.isValid
      ? ((pb.authStore.model?.displayName as string) || (pb.authStore.model?.name as string) || '')
      : '';
  return {
    ...DEFAULT_PROFILE,
    fullName: accountFallbackName,
  };
}

let sharedScopeKey: string | null = null;
let sharedProfile: CandidateProfile | null = null;
let sharedError: string | null = null;
let sharedLoading = false;
let inFlightFetch: Promise<void> | null = null;
let inFlightSave: Promise<CandidateProfile> = Promise.resolve(DEFAULT_PROFILE);
const subscribers = new Set<() => void>();

function notifySubscribers() {
  subscribers.forEach((listener) => listener());
}

function resolveScopeKey(userId?: string | null): string {
  return !isOfflineMode() && userId ? `user:${userId}` : 'guest';
}

function ensureSharedState(userId?: string | null): CandidateProfile {
  const nextScope = resolveScopeKey(userId);
  if (sharedScopeKey !== nextScope || !sharedProfile) {
    sharedScopeKey = nextScope;
    const uid = nextScope === 'guest' ? null : userId;
    sharedProfile = readScopedJson<CandidateProfile>(
      STORAGE_KEY,
      defaultProfileForUser(uid),
      undefined,
      uid
    );
    sharedError = null;
    inFlightFetch = null;
  }
  return sharedProfile;
}

export function useCandidateProfile() {
  const userId = getActiveUserId();
  const [, setVersion] = useState(0);

  const profile = ensureSharedState(userId);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    subscribers.add(bump);
    return () => {
      subscribers.delete(bump);
    };
  }, []);

  const fetchProfile = useCallback(async () => {
    const activeUid = getActiveUserId();
    const scope = resolveScopeKey(activeUid);
    if (scope === 'guest' || !activeUid) {
      sharedScopeKey = 'guest';
      sharedProfile = readScopedJson<CandidateProfile>(
        STORAGE_KEY,
        DEFAULT_PROFILE,
        undefined,
        null
      );
      sharedError = null;
      sharedLoading = false;
      notifySubscribers();
      return;
    }

    if (inFlightFetch) return inFlightFetch;

    sharedLoading = true;
    notifySubscribers();

    inFlightFetch = (async () => {
      try {
        const result = await pb.collection('candidate_profiles').getList<CandidateProfile>(1, 1, {
          sort: '-created',
          requestKey: null,
        });
        if (resolveScopeKey(getActiveUserId()) !== scope) return;

        if (result.items.length > 0) {
          const first = result.items[0];
          const rec = {
            ...first,
            fullName:
              first.fullName ||
              (pb.authStore.model?.displayName as string) ||
              (pb.authStore.model?.name as string) ||
              '',
          };
          sharedProfile = rec;
          writeScopedJson(STORAGE_KEY, rec, undefined, activeUid);
        } else {
          const fresh = defaultProfileForUser(activeUid);
          sharedProfile = fresh;
          writeScopedJson(STORAGE_KEY, fresh, undefined, activeUid);
        }
        sharedError = null;
      } catch (err: unknown) {
        console.warn('Could not load candidate profile from PocketBase:', err);
        sharedProfile = readScopedJson<CandidateProfile>(
          STORAGE_KEY,
          defaultProfileForUser(activeUid),
          undefined,
          activeUid
        );
        sharedError = 'Using cached candidate profile.';
      } finally {
        sharedLoading = false;
        inFlightFetch = null;
        notifySubscribers();
      }
    })();

    return inFlightFetch;
  }, []);

  useEffect(() => {
    ensureSharedState(userId);
    notifySubscribers();
    void fetchProfile();
  }, [userId, fetchProfile]);

  const saveProfile = useCallback(async (updated: Partial<CandidateProfile>) => {
    const activeUid = getActiveUserId();
    const normalized: Partial<CandidateProfile> = { ...updated };
    for (const key of ['linkedinUrl', 'githubUrl', 'portfolioUrl'] as const) {
      if (normalized[key] !== undefined) {
        const cleaned = sanitizeUrl(normalized[key]);
        normalized[key] = cleaned === '#' ? '' : cleaned;
      }
    }

    const base = ensureSharedState(activeUid);
    const next: CandidateProfile = { ...base, ...normalized };
    sharedProfile = next;
    writeScopedJson(STORAGE_KEY, next, undefined, activeUid);
    notifySubscribers();

    const task = inFlightSave.catch(() => next).then(async () => {
      const latest = ensureSharedState(activeUid);
      if (!isOfflineMode() && activeUid) {
        try {
          if (latest.id && latest.id !== 'default-profile') {
            const { id: _id, owner: _owner, ...updatePayload } = latest;
            const savedRecord = await pb
              .collection('candidate_profiles')
              .update<CandidateProfile>(latest.id, updatePayload);
            sharedProfile = { ...latest, ...savedRecord };
            writeScopedJson(STORAGE_KEY, sharedProfile, undefined, activeUid);
          } else {
            const { id: _unusedId, ...createPayload } = latest;
            const created = await pb.collection('candidate_profiles').create<CandidateProfile>({
              ...createPayload,
              owner: activeUid,
            });
            sharedProfile = created;
            writeScopedJson(STORAGE_KEY, created, undefined, activeUid);
          }
          sharedError = null;
        } catch (err: unknown) {
          console.error('Failed to sync profile to PocketBase:', err);
          sharedError =
            err instanceof Error ? `Gagal menyinkronkan profil ke Cloud: ${err.message}` : 'Gagal menyinkronkan profil ke Cloud.';
        } finally {
          notifySubscribers();
        }
      }
      return sharedProfile || next;
    });

    inFlightSave = task;
    return task;
  }, []);

  return {
    profile,
    loading: sharedLoading,
    error: sharedError,
    saveProfile,
    reload: fetchProfile,
  };
}

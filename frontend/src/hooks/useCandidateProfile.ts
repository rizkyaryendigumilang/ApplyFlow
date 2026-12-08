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

export function useCandidateProfile() {
  const userId = getActiveUserId();
  const [profile, setProfile] = useState<CandidateProfile>(() =>
    readScopedJson<CandidateProfile>(STORAGE_KEY, defaultProfileForUser(userId), undefined, userId)
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchProfile = useCallback(async () => {
    const activeUid = getActiveUserId();
    if (isOfflineMode() || !activeUid) {
      setProfile(readScopedJson<CandidateProfile>(STORAGE_KEY, DEFAULT_PROFILE, undefined, null));
      setError(null);
      return;
    }
    setLoading(true);
    try {
      const records = await pb.collection('candidate_profiles').getFullList<CandidateProfile>({
        sort: '-created',
        limit: 1,
        requestKey: null,
      });
      if (records.length > 0) {
        const rec = {
          ...records[0],
          fullName:
            records[0].fullName ||
            (pb.authStore.model?.displayName as string) ||
            (pb.authStore.model?.name as string) ||
            '',
        };
        setProfile(rec);
        writeScopedJson(STORAGE_KEY, rec, undefined, activeUid);
      } else {
        const fresh = defaultProfileForUser(activeUid);
        setProfile(fresh);
        writeScopedJson(STORAGE_KEY, fresh, undefined, activeUid);
      }
      setError(null);
    } catch (err: unknown) {
      console.warn('Could not load candidate profile from PocketBase:', err);
      setProfile(
        readScopedJson<CandidateProfile>(STORAGE_KEY, defaultProfileForUser(activeUid), undefined, activeUid)
      );
      setError('Using cached candidate profile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setProfile(readScopedJson<CandidateProfile>(STORAGE_KEY, defaultProfileForUser(userId), undefined, userId));
    void fetchProfile();
  }, [userId, fetchProfile]);

  const saveProfile = async (updated: Partial<CandidateProfile>) => {
    const activeUid = getActiveUserId();
    const normalized: Partial<CandidateProfile> = { ...updated };
    for (const key of ['linkedinUrl', 'githubUrl', 'portfolioUrl'] as const) {
      if (normalized[key] !== undefined) {
        const cleaned = sanitizeUrl(normalized[key]);
        normalized[key] = cleaned === '#' ? '' : cleaned;
      }
    }
    const next: CandidateProfile = { ...profile, ...normalized };
    setProfile(next);
    writeScopedJson(STORAGE_KEY, next, undefined, activeUid);

    if (!isOfflineMode() && activeUid) {
      try {
        if (profile.id && profile.id !== 'default-profile') {
          await pb.collection('candidate_profiles').update(profile.id, normalized);
        } else {
          const created = await pb.collection('candidate_profiles').create<CandidateProfile>({
            ...next,
            owner: activeUid,
          });
          setProfile(created);
          writeScopedJson(STORAGE_KEY, created, undefined, activeUid);
        }
      } catch (err: unknown) {
        console.error('Failed to sync profile to PocketBase:', err);
      }
    }
    return next;
  };

  return { profile, loading, error, saveProfile, reload: fetchProfile };
}

import { useState, useEffect, useCallback } from 'react';
import { pb, isOfflineMode } from '../lib/pocketbase';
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

export function useCandidateProfile() {
  const [profile, setProfile] = useState<CandidateProfile>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : DEFAULT_PROFILE;
    } catch {
      return DEFAULT_PROFILE;
    }
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchProfile = useCallback(async () => {
    if (isOfflineMode() || !pb.authStore.isValid) return;
    setLoading(true);
    try {
      const records = await pb.collection('candidate_profiles').getFullList<CandidateProfile>({
        sort: '-created',
        limit: 1,
      });
      if (records.length > 0) {
        setProfile(records[0]);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(records[0]));
      }
      setError(null);
    } catch (err: unknown) {
      console.warn('Could not load candidate profile from PocketBase:', err);
      setError('Using cached candidate profile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const saveProfile = async (updated: Partial<CandidateProfile>) => {
    const normalized: Partial<CandidateProfile> = { ...updated };
    for (const key of ['linkedinUrl', 'githubUrl', 'portfolioUrl'] as const) {
      if (normalized[key] !== undefined) {
        const cleaned = sanitizeUrl(normalized[key]);
        normalized[key] = cleaned === '#' ? '' : cleaned;
      }
    }
    const next: CandidateProfile = { ...profile, ...normalized };
    setProfile(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));

    if (!isOfflineMode() && pb.authStore.isValid) {
      try {
        if (profile.id && profile.id !== 'default-profile') {
          await pb.collection('candidate_profiles').update(profile.id, normalized);
        } else {
          const created = await pb.collection('candidate_profiles').create<CandidateProfile>({
            ...normalized,
            owner: pb.authStore.model?.id,
          });
          setProfile(created);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(created));
        }
      } catch (err: unknown) {
        console.error('Failed to sync profile to PocketBase:', err);
      }
    }
    return next;
  };

  return { profile, loading, error, saveProfile, reload: fetchProfile };
}

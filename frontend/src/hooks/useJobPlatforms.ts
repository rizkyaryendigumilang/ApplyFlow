import { useState, useEffect, useCallback } from 'react';
import {
  DEFAULT_PLATFORM_PRESETS,
  type JobPlatformPreset,
} from '../lib/job-scout-engine';
import { getActiveUserId, isOfflineMode, pb } from '../lib/pocketbase';
import { scopedStorageKey } from '../lib/storage-scope';

export const PLATFORMS_STORAGE_KEY = 'applyflow_custom_job_platforms';

function mergeWithRemoteCustom(localList: JobPlatformPreset[]): JobPlatformPreset[] {
  const remoteCustom = pb.authStore.model?.customPlatforms;
  if (pb.authStore.isValid && Array.isArray(remoteCustom)) {
    return [
      ...DEFAULT_PLATFORM_PRESETS,
      ...(remoteCustom as JobPlatformPreset[]).filter((p) => p && p.isCustom && p.name && p.urlTemplate),
    ];
  }
  return pb.authStore.isValid ? DEFAULT_PLATFORM_PRESETS : localList;
}

export function loadStoredPlatforms(): JobPlatformPreset[] {
  if (typeof window === 'undefined') return DEFAULT_PLATFORM_PRESETS;
  const uid = getActiveUserId();
  if (uid) {
    return mergeWithRemoteCustom(DEFAULT_PLATFORM_PRESETS);
  }
  try {
    const raw = localStorage.getItem(scopedStorageKey(PLATFORMS_STORAGE_KEY, null));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // fallback
  }
  return DEFAULT_PLATFORM_PRESETS;
}

function syncCustomPlatformsToPb(all: JobPlatformPreset[]) {
  const userId = getActiveUserId();
  if (!isOfflineMode() && pb.authStore.isValid && userId) {
    const customOnly = all.filter((p) => p.isCustom);
    void pb
      .collection('users')
      .update(userId, { customPlatforms: customOnly })
      .catch((err) => console.warn('Could not sync custom platforms to PocketBase:', err));
  }
}

export function useJobPlatforms() {
  const userId = getActiveUserId();
  const [platforms, setPlatforms] = useState<JobPlatformPreset[]>(loadStoredPlatforms);

  const savePlatforms = useCallback((next: JobPlatformPreset[]) => {
    const uid = getActiveUserId();
    setPlatforms(next);
    try {
      localStorage.setItem(scopedStorageKey(PLATFORMS_STORAGE_KEY, uid), JSON.stringify(next));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('applyflow_platforms_changed'));
      }
    } catch (err) {
      console.warn('Could not persist custom job platforms to localStorage:', err);
    }
    syncCustomPlatformsToPb(next);
  }, []);

  const addPlatform = useCallback(
    (name: string, urlTemplate: string, description?: string) => {
      const cleanName = name.trim();
      const cleanUrl = urlTemplate.trim();
      if (!cleanName || !cleanUrl) return;

      let domain = '';
      try {
        const u = new URL(cleanUrl.includes('://') ? cleanUrl : `https://${cleanUrl}`);
        domain = u.hostname;
      } catch {
        domain = cleanName.toLowerCase().replace(/\s+/g, '') + '.com';
      }

      const newPreset: JobPlatformPreset = {
        id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        urlTemplate: cleanUrl,
        domain,
        description: description?.trim() || `Portal karier kustom untuk ${cleanName}`,
        isCustom: true,
      };

      const uid = getActiveUserId();
      setPlatforms((prev) => {
        const next = [...prev, newPreset];
        try {
          localStorage.setItem(scopedStorageKey(PLATFORMS_STORAGE_KEY, uid), JSON.stringify(next));
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('applyflow_platforms_changed'));
          }
        } catch (err) {
          console.warn('Could not persist custom job platforms:', err);
        }
        syncCustomPlatformsToPb(next);
        return next;
      });
    },
    []
  );

  const removePlatform = useCallback((id: string) => {
    const uid = getActiveUserId();
    setPlatforms((prev) => {
      const next = prev.filter((p) => p.id !== id || !p.isCustom);
      try {
        localStorage.setItem(scopedStorageKey(PLATFORMS_STORAGE_KEY, uid), JSON.stringify(next));
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('applyflow_platforms_changed'));
        }
      } catch (err) {
        console.warn('Could not persist platform deletion:', err);
      }
      syncCustomPlatformsToPb(next);
      return next;
    });
  }, []);

  const resetPlatforms = useCallback(() => {
    savePlatforms(DEFAULT_PLATFORM_PRESETS);
  }, [savePlatforms]);

  useEffect(() => {
    setPlatforms(loadStoredPlatforms());
    const expectedKey = scopedStorageKey(PLATFORMS_STORAGE_KEY, userId);
    const handleStorage = (e: StorageEvent) => {
      if (e.key === expectedKey) {
        setPlatforms(loadStoredPlatforms());
      }
    };

    const handleCustom = () => {
      setPlatforms(loadStoredPlatforms());
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('applyflow_platforms_changed', handleCustom);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('applyflow_platforms_changed', handleCustom);
    };
  }, [userId]);

  return {
    platforms,
    addPlatform,
    removePlatform,
    resetPlatforms,
  };
}

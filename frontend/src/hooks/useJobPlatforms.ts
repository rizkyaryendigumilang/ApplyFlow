import { useState, useEffect, useCallback } from 'react';
import {
  DEFAULT_PLATFORM_PRESETS,
  type JobPlatformPreset,
} from '../lib/job-scout-engine';
import { isOfflineMode, pb } from '../lib/pocketbase';

export const PLATFORMS_STORAGE_KEY = 'applyflow_custom_job_platforms';

function mergeWithRemoteCustom(localList: JobPlatformPreset[]): JobPlatformPreset[] {
  const remoteCustom = pb.authStore.model?.customPlatforms;
  if (pb.authStore.isValid && Array.isArray(remoteCustom)) {
    return [
      ...DEFAULT_PLATFORM_PRESETS,
      ...(remoteCustom as JobPlatformPreset[]).filter((p) => p && p.isCustom && p.name && p.urlTemplate),
    ];
  }
  return localList;
}

export function loadStoredPlatforms(): JobPlatformPreset[] {
  if (typeof window === 'undefined') return DEFAULT_PLATFORM_PRESETS;
  try {
    const raw = localStorage.getItem(PLATFORMS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return mergeWithRemoteCustom(parsed);
      }
    }
  } catch {
    // fallback
  }
  return mergeWithRemoteCustom(DEFAULT_PLATFORM_PRESETS);
}

function syncCustomPlatformsToPb(all: JobPlatformPreset[]) {
  const userId = pb.authStore.model?.id;
  if (!isOfflineMode() && pb.authStore.isValid && userId) {
    const customOnly = all.filter((p) => p.isCustom);
    void pb
      .collection('users')
      .update(userId, { customPlatforms: customOnly })
      .catch((err) => console.warn('Could not sync custom platforms to PocketBase:', err));
  }
}

export function useJobPlatforms() {
  const [platforms, setPlatforms] = useState<JobPlatformPreset[]>(loadStoredPlatforms);

  const savePlatforms = useCallback((next: JobPlatformPreset[]) => {
    setPlatforms(next);
    try {
      localStorage.setItem(PLATFORMS_STORAGE_KEY, JSON.stringify(next));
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

      setPlatforms((prev) => {
        const next = [...prev, newPreset];
        try {
          localStorage.setItem(PLATFORMS_STORAGE_KEY, JSON.stringify(next));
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
    setPlatforms((prev) => {
      const next = prev.filter((p) => p.id !== id || !p.isCustom);
      try {
        localStorage.setItem(PLATFORMS_STORAGE_KEY, JSON.stringify(next));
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
    const handleStorage = (e: StorageEvent) => {
      if (e.key === PLATFORMS_STORAGE_KEY) {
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
  }, []);

  return {
    platforms,
    addPlatform,
    removePlatform,
    resetPlatforms,
  };
}

import { useState, useCallback, useEffect } from 'react';
import {
  DEFAULT_PREFERENCES,
  sanitizePreferencesForStorage,
  type CRMPreferences,
} from '../lib/preferences-helpers.ts';
import { getActiveUserId, isOfflineMode, pb } from '../lib/pocketbase';
import { scopedStorageKey } from '../lib/storage-scope';

export { DEFAULT_PREFERENCES, sanitizePreferencesForStorage, type CRMPreferences };

const STORAGE_KEY = 'junction_crm_preferences';

function loadInitialPreferences(userId?: string | null): CRMPreferences {
  const remote = pb.authStore.model?.crmPreferences;
  if (pb.authStore.isValid && remote && typeof remote === 'object') {
    return sanitizePreferencesForStorage(remote as Record<string, unknown>);
  }
  try {
    const saved = localStorage.getItem(scopedStorageKey(STORAGE_KEY, userId));
    if (saved) {
      const parsed = JSON.parse(saved) as Record<string, unknown>;
      const cleaned = sanitizePreferencesForStorage(parsed);
      if ('telegramBotToken' in parsed) {
        localStorage.setItem(scopedStorageKey(STORAGE_KEY, userId), JSON.stringify(cleaned));
      }
      return cleaned;
    }
  } catch {
    // fallback
  }
  return DEFAULT_PREFERENCES;
}

export function usePreferences() {
  const userId = getActiveUserId();
  const [preferences, setPreferences] = useState<CRMPreferences>(() => loadInitialPreferences(userId));
  const [savedStatus, setSavedStatus] = useState<'saved' | 'saving'>('saved');

  useEffect(() => {
    setPreferences(loadInitialPreferences(userId));
    return pb.authStore.onChange(() => {
      const uid = getActiveUserId();
      const remote = pb.authStore.model?.crmPreferences;
      if (pb.authStore.isValid && remote && typeof remote === 'object') {
        const cleaned = sanitizePreferencesForStorage(remote as Record<string, unknown>);
        setPreferences(cleaned);
        try {
          localStorage.setItem(scopedStorageKey(STORAGE_KEY, uid), JSON.stringify(cleaned));
        } catch {
          // ignore
        }
      } else if (!pb.authStore.isValid) {
        setPreferences(loadInitialPreferences(null));
      }
    });
  }, [userId]);

  const persistToBackend = useCallback((next: CRMPreferences) => {
    const uid = getActiveUserId();
    if (!isOfflineMode() && pb.authStore.isValid && uid) {
      void pb
        .collection('users')
        .update(uid, { crmPreferences: next })
        .catch((err) => console.warn('Could not sync preferences to PocketBase:', err));
    }
  }, []);

  const updatePreferences = useCallback((updates: Partial<CRMPreferences>) => {
    const uid = getActiveUserId();
    setSavedStatus('saving');
    if (updates.locale && typeof window !== 'undefined') {
      localStorage.setItem('junction_crm_locale', updates.locale);
      window.dispatchEvent(new CustomEvent('junction_locale_changed', { detail: updates.locale }));
    }
    setPreferences((prev) => {
      const next = sanitizePreferencesForStorage({ ...prev, ...updates } as Record<string, unknown>);
      try {
        localStorage.setItem(scopedStorageKey(STORAGE_KEY, uid), JSON.stringify(next));
      } catch (err) {
        console.warn('Could not write preferences to localStorage:', err);
      }
      persistToBackend(next);
      return next;
    });
    setTimeout(() => {
      setSavedStatus('saved');
    }, 400);
  }, [persistToBackend]);

  const resetPreferences = useCallback(() => {
    const uid = getActiveUserId();
    setPreferences(DEFAULT_PREFERENCES);
    try {
      localStorage.setItem(scopedStorageKey(STORAGE_KEY, uid), JSON.stringify(DEFAULT_PREFERENCES));
    } catch {
      // ignore
    }
    persistToBackend(DEFAULT_PREFERENCES);
  }, [persistToBackend]);

  return {
    preferences,
    updatePreferences,
    resetPreferences,
    savedStatus,
  };
}

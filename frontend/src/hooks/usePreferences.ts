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

let sharedPrefScope: string | null = null;
let sharedPreferences: CRMPreferences = DEFAULT_PREFERENCES;
let sharedSavedStatus: 'saved' | 'saving' = 'saved';
const prefSubscribers = new Set<() => void>();

function notifyPrefSubscribers() {
  prefSubscribers.forEach((fn) => fn());
}

function ensureSharedPrefs(userId?: string | null): CRMPreferences {
  const scope = userId || 'guest';
  if (sharedPrefScope !== scope) {
    sharedPrefScope = scope;
    sharedPreferences = loadInitialPreferences(userId);
  }
  return sharedPreferences;
}

export function usePreferences() {
  const userId = getActiveUserId();
  const [, setTick] = useState(0);

  const preferences = ensureSharedPrefs(userId);

  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    prefSubscribers.add(bump);
    return () => {
      prefSubscribers.delete(bump);
    };
  }, []);

  useEffect(() => {
    sharedPrefScope = userId || 'guest';
    sharedPreferences = loadInitialPreferences(userId);
    notifyPrefSubscribers();

    return pb.authStore.onChange(() => {
      const uid = getActiveUserId();
      sharedPrefScope = uid || 'guest';
      const remote = pb.authStore.model?.crmPreferences;
      if (pb.authStore.isValid && remote && typeof remote === 'object') {
        const cleaned = sanitizePreferencesForStorage(remote as Record<string, unknown>);
        sharedPreferences = cleaned;
        try {
          localStorage.setItem(scopedStorageKey(STORAGE_KEY, uid), JSON.stringify(cleaned));
        } catch {
          // ignore
        }
      } else {
        sharedPreferences = loadInitialPreferences(uid);
      }
      notifyPrefSubscribers();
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

  const updatePreferences = useCallback(
    (updates: Partial<CRMPreferences>) => {
      const uid = getActiveUserId();
      sharedSavedStatus = 'saving';
      if (updates.locale && typeof window !== 'undefined') {
        localStorage.setItem('junction_crm_locale', updates.locale);
        window.dispatchEvent(new CustomEvent('junction_locale_changed', { detail: updates.locale }));
      }
      const next = sanitizePreferencesForStorage({
        ...ensureSharedPrefs(uid),
        ...updates,
      } as Record<string, unknown>);
      sharedPreferences = next;
      try {
        localStorage.setItem(scopedStorageKey(STORAGE_KEY, uid), JSON.stringify(next));
      } catch (err) {
        console.warn('Could not write preferences to localStorage:', err);
      }
      persistToBackend(next);
      notifyPrefSubscribers();
      setTimeout(() => {
        sharedSavedStatus = 'saved';
        notifyPrefSubscribers();
      }, 400);
    },
    [persistToBackend]
  );

  const resetPreferences = useCallback(() => {
    const uid = getActiveUserId();
    sharedPreferences = DEFAULT_PREFERENCES;
    try {
      localStorage.setItem(scopedStorageKey(STORAGE_KEY, uid), JSON.stringify(DEFAULT_PREFERENCES));
    } catch {
      // ignore
    }
    persistToBackend(DEFAULT_PREFERENCES);
    notifyPrefSubscribers();
  }, [persistToBackend]);

  return {
    preferences,
    updatePreferences,
    resetPreferences,
    savedStatus: sharedSavedStatus,
  };
}

import { useState, useCallback, useEffect } from 'react';
import {
  DEFAULT_PREFERENCES,
  sanitizePreferencesForStorage,
  type CRMPreferences,
} from '../lib/preferences-helpers.ts';
import { isOfflineMode, pb } from '../lib/pocketbase';

export { DEFAULT_PREFERENCES, sanitizePreferencesForStorage, type CRMPreferences };

const STORAGE_KEY = 'junction_crm_preferences';

function loadInitialPreferences(): CRMPreferences {
  const remote = pb.authStore.model?.crmPreferences;
  if (pb.authStore.isValid && remote && typeof remote === 'object') {
    return sanitizePreferencesForStorage(remote as Record<string, unknown>);
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Record<string, unknown>;
      const cleaned = sanitizePreferencesForStorage(parsed);
      if ('telegramBotToken' in parsed) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
      }
      return cleaned;
    }
  } catch {
    // fallback
  }
  return DEFAULT_PREFERENCES;
}

export function usePreferences() {
  const [preferences, setPreferences] = useState<CRMPreferences>(loadInitialPreferences);
  const [savedStatus, setSavedStatus] = useState<'saved' | 'saving'>('saved');

  useEffect(() => {
    return pb.authStore.onChange(() => {
      const remote = pb.authStore.model?.crmPreferences;
      if (pb.authStore.isValid && remote && typeof remote === 'object') {
        const cleaned = sanitizePreferencesForStorage(remote as Record<string, unknown>);
        setPreferences(cleaned);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
        } catch {
          // ignore
        }
      }
    });
  }, []);

  const persistToBackend = useCallback((next: CRMPreferences) => {
    const userId = pb.authStore.model?.id;
    if (!isOfflineMode() && pb.authStore.isValid && userId) {
      void pb
        .collection('users')
        .update(userId, { crmPreferences: next })
        .catch((err) => console.warn('Could not sync preferences to PocketBase:', err));
    }
  }, []);

  const updatePreferences = useCallback((updates: Partial<CRMPreferences>) => {
    setSavedStatus('saving');
    if (updates.locale && typeof window !== 'undefined') {
      localStorage.setItem('junction_crm_locale', updates.locale);
      window.dispatchEvent(new CustomEvent('junction_locale_changed', { detail: updates.locale }));
    }
    setPreferences(prev => {
      const next = sanitizePreferencesForStorage({ ...prev, ...updates } as Record<string, unknown>);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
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
    setPreferences(DEFAULT_PREFERENCES);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_PREFERENCES));
    persistToBackend(DEFAULT_PREFERENCES);
  }, [persistToBackend]);

  return {
    preferences,
    updatePreferences,
    resetPreferences,
    savedStatus,
  };
}

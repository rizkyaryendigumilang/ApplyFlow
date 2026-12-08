export const USER_SCOPED_BASE_KEYS = [
  'career_crm_mock_applications',
  'career_crm_interviews',
  'career_crm_candidate_profile',
  'career_crm_job_leads',
  'career_crm_offers',
  'career_crm_professional_contacts',
  'career_crm_recruitment_notifications',
  'career_crm_gmail_connection',
  'career_crm_team_members',
  'applyflow_scraped_jobs_v1',
  'applyflow_custom_job_platforms',
  'junction_crm_preferences',
  'junction_auto_backup_latest',
  'junction_auto_backup_config',
  'junction_read_notifications',
  'junction_recent_searches',
  'junction_onboarding_completed',
  'junction_onboarding_data',
  'career_crm_linkedin_quota_v1',
] as const;

export function normalizeScopeId(userId?: string | null): string {
  const clean = typeof userId === 'string' ? userId.trim() : '';
  return clean ? `user_${clean}` : 'guest';
}

export function scopedStorageKey(baseKey: string, userId?: string | null): string {
  return `${baseKey}::${normalizeScopeId(userId)}`;
}

function getDefaultStorage(): Storage | undefined {
  return typeof window !== 'undefined' ? window.localStorage : undefined;
}

export function getCurrentBrowserUserId(): string | null {
  if (typeof window === 'undefined') return null;
  const readRecordId = (raw: string | null): string | null => {
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as { token?: string; record?: { id?: string } };
      return parsed?.token && parsed?.record?.id ? String(parsed.record.id) : null;
    } catch {
      return null;
    }
  };
  try {
    return (
      readRecordId(window.sessionStorage.getItem('applyflow_pb_auth_session')) ||
      readRecordId(window.localStorage.getItem('applyflow_pb_auth_local'))
    );
  } catch {
    return null;
  }
}

export function readScopedJson<T>(
  baseKey: string,
  fallback: T,
  storage?: Storage,
  userId?: string | null
): T {
  const store = storage || getDefaultStorage();
  if (!store) return fallback;
  try {
    const raw = store.getItem(scopedStorageKey(baseKey, userId));
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeScopedJson(
  baseKey: string,
  value: unknown,
  storage?: Storage,
  userId?: string | null
): void {
  const store = storage || getDefaultStorage();
  if (!store) return;
  try {
    store.setItem(scopedStorageKey(baseKey, userId), JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function removeScopedKey(baseKey: string, storage?: Storage, userId?: string | null): void {
  const store = storage || getDefaultStorage();
  if (!store) return;
  try {
    store.removeItem(scopedStorageKey(baseKey, userId));
  } catch {
    // ignore
  }
}

export function clearLegacyGlobalCache(storage?: Storage): void {
  const store = storage || getDefaultStorage();
  if (!store) return;
  for (const baseKey of USER_SCOPED_BASE_KEYS) {
    try {
      store.removeItem(baseKey);
    } catch {
      // ignore
    }
  }
}

export function clearScopedCache(scopeId: string = 'guest', storage?: Storage): void {
  const store = storage || getDefaultStorage();
  if (!store) return;
  const normalized = scopeId.startsWith('user_') || scopeId === 'guest' ? scopeId : normalizeScopeId(scopeId);
  for (const baseKey of USER_SCOPED_BASE_KEYS) {
    try {
      store.removeItem(`${baseKey}::${normalized}`);
    } catch {
      // ignore
    }
  }
}

/**
 * Wipes a logging-out Cloud user's scoped cache plus any pre-migration un-prefixed global keys,
 * leaving the offline `guest` namespace untouched unless cleared explicitly.
 */
export function clearUserAndLegacyCache(userId?: string | null, storage?: Storage): void {
  if (userId && userId.trim()) {
    clearScopedCache(`user_${userId.trim()}`, storage);
  }
  clearLegacyGlobalCache(storage);
}

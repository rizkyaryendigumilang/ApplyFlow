import PocketBase, { BaseAuthStore, type AuthModel } from 'pocketbase';
import type { Application, CVArtifact, Interview } from './pb-types.ts';
import { clearUserAndLegacyCache, normalizeScopeId } from './storage-scope.ts';

export const AUTH_LOCAL_KEY = 'applyflow_pb_auth_local';
export const AUTH_SESSION_KEY = 'applyflow_pb_auth_session';
export const LOCAL_MODE_FLAG_KEY = 'applyflow_local_mode';
const LEGACY_PB_AUTH_KEY = 'pocketbase_auth';
const LEGACY_REMEMBER_KEY = 'junction_remember';
const LEGACY_SESSION_KEY = 'junction_session';

export type PersistencePreference = 'local' | 'session';

function safeGet(store: Storage | undefined, key: string): string | null {
  try {
    return store ? store.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSet(store: Storage | undefined, key: string, value: string): void {
  try {
    store?.setItem(key, value);
  } catch {
    // ignore storage errors
  }
}

function safeRemove(store: Storage | undefined, key: string): void {
  try {
    store?.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

/**
 * Tab-aware PocketBase AuthStore that persists remembered logins in localStorage
 * and non-remembered logins strictly in sessionStorage + memory without cross-tab wiping.
 */
export class ApplyFlowAuthStore extends BaseAuthStore {
  private localStore?: Storage;
  private sessionStore?: Storage;
  private persistencePref: PersistencePreference;

  constructor(localStore?: Storage, sessionStore?: Storage) {
    super();
    this.localStore =
      localStore || (typeof window !== 'undefined' ? window.localStorage : undefined);
    this.sessionStore =
      sessionStore || (typeof window !== 'undefined' ? window.sessionStorage : undefined);
    this.persistencePref = 'local';
    this.hydrateFromStorage();
  }

  private hydrateFromStorage(): void {
    const sessionRaw = safeGet(this.sessionStore, AUTH_SESSION_KEY);
    if (sessionRaw) {
      try {
        const parsed = JSON.parse(sessionRaw) as {
          token?: string;
          model?: AuthModel;
          record?: AuthModel;
        };
        if (parsed?.token) {
          this.persistencePref = 'session';
          super.save(parsed.token, parsed.model || parsed.record || null);
          return;
        }
      } catch {
        safeRemove(this.sessionStore, AUTH_SESSION_KEY);
      }
    }

    const localRaw = safeGet(this.localStore, AUTH_LOCAL_KEY);
    if (localRaw) {
      try {
        const parsed = JSON.parse(localRaw) as {
          token?: string;
          model?: AuthModel;
          record?: AuthModel;
        };
        if (parsed?.token) {
          this.persistencePref = 'local';
          super.save(parsed.token, parsed.model || parsed.record || null);
          return;
        }
      } catch {
        safeRemove(this.localStore, AUTH_LOCAL_KEY);
      }
    }

    // One-time migration from PocketBase default LocalAuthStore key if user chose "remember me"
    const legacyRaw = safeGet(this.localStore, LEGACY_PB_AUTH_KEY);
    const legacyRemember = safeGet(this.localStore, LEGACY_REMEMBER_KEY);
    if (legacyRaw && legacyRemember === 'true') {
      try {
        const parsed = JSON.parse(legacyRaw) as {
          token?: string;
          model?: AuthModel;
          record?: AuthModel;
        };
        if (parsed?.token) {
          const model = parsed.model || parsed.record || null;
          this.persistencePref = 'local';
          safeSet(this.localStore, AUTH_LOCAL_KEY, JSON.stringify({ token: parsed.token, model }));
          safeRemove(this.localStore, LEGACY_PB_AUTH_KEY);
          safeRemove(this.localStore, LEGACY_REMEMBER_KEY);
          safeRemove(this.localStore, LEGACY_SESSION_KEY);
          super.save(parsed.token, model);
          return;
        }
      } catch {
        // ignore corrupt legacy auth payload
      }
    }
    safeRemove(this.localStore, LEGACY_PB_AUTH_KEY);
    safeRemove(this.localStore, LEGACY_REMEMBER_KEY);
    safeRemove(this.localStore, LEGACY_SESSION_KEY);
  }

  getPersistencePreference(): PersistencePreference {
    return this.persistencePref;
  }

  setPersistencePreference(pref: PersistencePreference): void {
    this.persistencePref = pref;
    if (!this.token) return;
    const payload = JSON.stringify({ token: this.token, model: this.model });
    if (pref === 'session') {
      safeSet(this.sessionStore, AUTH_SESSION_KEY, payload);
      safeRemove(this.localStore, AUTH_LOCAL_KEY);
    } else {
      safeSet(this.localStore, AUTH_LOCAL_KEY, payload);
      safeRemove(this.sessionStore, AUTH_SESSION_KEY);
    }
  }

  override save(token: string, model?: AuthModel): void {
    super.save(token, model);
    if (!token) return;
    const payload = JSON.stringify({ token, model: model || null });
    if (this.persistencePref === 'session') {
      safeSet(this.sessionStore, AUTH_SESSION_KEY, payload);
      safeRemove(this.localStore, AUTH_LOCAL_KEY);
    } else {
      safeSet(this.localStore, AUTH_LOCAL_KEY, payload);
      safeRemove(this.sessionStore, AUTH_SESSION_KEY);
    }
  }

  override clear(): void {
    super.clear();
    safeRemove(this.sessionStore, AUTH_SESSION_KEY);
    safeRemove(this.localStore, AUTH_LOCAL_KEY);
    safeRemove(this.localStore, LEGACY_PB_AUTH_KEY);
    safeRemove(this.localStore, LEGACY_REMEMBER_KEY);
    safeRemove(this.localStore, LEGACY_SESSION_KEY);
  }
}

const pbBaseUrl =
  (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_POCKETBASE_URL ||
  'http://127.0.0.1:8090';

export const applyFlowAuthStore = new ApplyFlowAuthStore();
export const pb = new PocketBase(pbBaseUrl, applyFlowAuthStore);

export const isOfflineMode = () => !pb.authStore.isValid;
export const getActiveUserId = () => (pb.authStore.isValid ? pb.authStore.model?.id || null : null);
export const getActiveScopeId = () => normalizeScopeId(getActiveUserId());
export const offline: {
  applications: Application[];
  interviews: Interview[];
  cvs: CVArtifact[];
} = {
  applications: [],
  interviews: [],
  cvs: [],
};

export const setSessionPersistence = (remember: boolean) => {
  applyFlowAuthStore.setPersistencePreference(remember ? 'local' : 'session');
};

export const getSessionPersistenceMode = (): 'local' | 'session' | 'offline' => {
  if (!pb.authStore.isValid) return 'offline';
  return applyFlowAuthStore.getPersistencePreference();
};

export const isLocalModeActive = (): boolean => {
  if (pb.authStore.isValid) return false;
  return typeof window !== 'undefined' && safeGet(window.sessionStorage, LOCAL_MODE_FLAG_KEY) === 'true';
};

export const enterLocalMode = (): void => {
  if (typeof window !== 'undefined') {
    safeSet(window.sessionStorage, LOCAL_MODE_FLAG_KEY, 'true');
  }
};

export const exitLocalMode = (): void => {
  if (typeof window !== 'undefined') {
    safeRemove(window.sessionStorage, LOCAL_MODE_FLAG_KEY);
    window.dispatchEvent(new Event('junction-session-cleared'));
  }
};

export const clearSession = () => {
  const previousUserId = pb.authStore.model?.id || null;
  if (previousUserId) {
    clearUserAndLegacyCache(previousUserId);
  }
  if (typeof window !== 'undefined') {
    safeRemove(window.sessionStorage, LOCAL_MODE_FLAG_KEY);
  }
  pb.authStore.clear();
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('junction-session-cleared'));
};

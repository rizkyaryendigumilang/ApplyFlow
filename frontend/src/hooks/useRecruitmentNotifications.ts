import { useState, useEffect, useCallback } from 'react';
import { pb, isOfflineMode, getActiveUserId } from '../lib/pocketbase';
import { readScopedJson, removeScopedKey, writeScopedJson } from '../lib/storage-scope';
import { isNativePlatform, openExternalAuthUrl } from '../lib/capacitor-auth';
import type { RecruitmentNotification, GmailConnection, Application, ApplicationDraft, ApplicationEvent } from '../lib/pb-types';
import { parseJobStreetNotification } from '../lib/jobstreet-parser';

const STORAGE_KEY_NOTIFS = 'career_crm_recruitment_notifications';
const STORAGE_KEY_GMAIL = 'career_crm_gmail_connection';

const DEFAULT_GMAIL: GmailConnection = {
  id: 'gmail-conn-default',
  email: '',
  syncStatus: 'idle',
  lastSyncedAt: '',
  autoCreateApplication: true,
};

export function useRecruitmentNotifications() {
  const userId = getActiveUserId();
  const [notifications, setNotifications] = useState<RecruitmentNotification[]>(() =>
    readScopedJson<RecruitmentNotification[]>(STORAGE_KEY_NOTIFS, [], undefined, userId)
  );

  const [gmailConnection, setGmailConnection] = useState<GmailConnection>(() =>
    readScopedJson<GmailConnection>(STORAGE_KEY_GMAIL, DEFAULT_GMAIL, undefined, userId)
  );

  const [loading, setLoading] = useState(false);

  const fetchAll = useCallback(async () => {
    const activeUid = getActiveUserId();
    if (isOfflineMode() || !activeUid) {
      setNotifications(readScopedJson<RecruitmentNotification[]>(STORAGE_KEY_NOTIFS, [], undefined, null));
      setGmailConnection(readScopedJson<GmailConnection>(STORAGE_KEY_GMAIL, DEFAULT_GMAIL, undefined, null));
      return;
    }
    setLoading(true);
    try {
      const [notifs, connsRes] = await Promise.all([
        pb.collection('recruitment_notifications').getFullList<RecruitmentNotification>({
          sort: '-created',
          requestKey: null,
        }),
        pb.collection('gmail_connections').getList<GmailConnection>(1, 1, {
          requestKey: null,
        }),
      ]);
      const conns = connsRes.items || [];
      setNotifications(notifs);
      writeScopedJson(STORAGE_KEY_NOTIFS, notifs, undefined, activeUid);
      if (conns.length > 0) {
        setGmailConnection(conns[0]);
        writeScopedJson(STORAGE_KEY_GMAIL, conns[0], undefined, activeUid);
      } else {
        setGmailConnection(DEFAULT_GMAIL);
        removeScopedKey(STORAGE_KEY_GMAIL, undefined, activeUid);
      }
    } catch (err) {
      console.warn('Could not load recruitment notifications:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setNotifications(readScopedJson<RecruitmentNotification[]>(STORAGE_KEY_NOTIFS, [], undefined, userId));
    setGmailConnection(readScopedJson<GmailConnection>(STORAGE_KEY_GMAIL, DEFAULT_GMAIL, undefined, userId));
    void fetchAll();
  }, [userId, fetchAll]);

  const updateGmailSetting = async (autoCreate: boolean) => {
    const activeUid = getActiveUserId();
    const updated = { ...gmailConnection, autoCreateApplication: autoCreate };
    setGmailConnection(updated);
    writeScopedJson(STORAGE_KEY_GMAIL, updated, undefined, activeUid);

    if (!isOfflineMode() && activeUid && !gmailConnection.id.startsWith('gmail-conn-')) {
      try {
        await pb.collection('gmail_connections').update(gmailConnection.id, {
          autoCreateApplication: autoCreate,
        });
      } catch (err) {
        console.error('Failed to update gmail connection setting:', err);
      }
    }
  };

  const processRawNotificationText = async (
    rawText: string,
    applications: Application[],
    addApplication: (draft: ApplicationDraft) => Promise<Application | unknown>,
    addEvent: (event: Omit<ApplicationEvent, 'id' | 'created'>) => Promise<unknown>
  ) => {
    const extracted = parseJobStreetNotification(rawText);
    if (!extracted) throw new Error('Could not parse any JobStreet notification format from this text.');

    const msgId = `js-msg-${Date.now()}`;
    const normCompany = extracted.company.toLowerCase().replace(/^(pt\b|cv\b)\s*/i, '').trim();
    const normPosition = extracted.position.toLowerCase().trim();

    // Application matching algorithm
    const matchedApp = applications.find(a => {
      const aComp = a.company.toLowerCase().replace(/^(pt\b|cv\b)\s*/i, '').trim();
      const aPos = a.position.toLowerCase().trim();
      const compMatch = aComp.includes(normCompany) || normCompany.includes(aComp);
      const posMatch = aPos.includes(normPosition) || normPosition.includes(aPos);
      return compMatch && posMatch;
    });

    let matchStatus: RecruitmentNotification['matchStatus'] = 'unmatched';
    let targetAppId: string | undefined = undefined;

    if (matchedApp) {
      matchStatus = 'matched';
      targetAppId = matchedApp.id;
      // Record immutable activity event
      await addEvent({
        application: matchedApp.id,
        eventType: extracted.eventType,
        eventAt: new Date().toISOString(),
        receivedAt: new Date().toISOString(),
        sourcePlatform: 'jobstreet',
        gmailMessageId: msgId,
        rawSubject: extracted.evidenceSnippet,
        evidenceSnippet: rawText.slice(0, 500),
      });
    } else if (gmailConnection.autoCreateApplication && extracted.confidence >= 80) {
      // Auto-create application from verified notification
      matchStatus = 'auto_created';
      try {
        const createdApp = (await addApplication({
          company: extracted.company,
          position: extracted.position,
          location: 'Jakarta (from JobStreet alert)',
          type: 'In-house',
          mode: 'Hybrid',
          salaryMin: 0,
          salaryMax: 0,
          salaryPeriod: 'monthly',
          status: 'Viewed',
          sentAt: new Date().toISOString().slice(0, 10),
          cvVersion: 'CV-Default',
          jobSource: 'JobStreet',
          applicationMethod: 'JobStreet Apply',
          autoCreated: true,
          needsReview: true,
          notes: `Auto-created from verified JobStreet notification: "${extracted.evidenceSnippet}"`,
        })) as Application;

        if (createdApp?.id) {
          targetAppId = createdApp.id;
          await addEvent({
            application: createdApp.id,
            eventType: extracted.eventType,
            eventAt: new Date().toISOString(),
            receivedAt: new Date().toISOString(),
            sourcePlatform: 'jobstreet',
            gmailMessageId: msgId,
            rawSubject: extracted.evidenceSnippet,
            evidenceSnippet: rawText.slice(0, 500),
          });
        }
      } catch (err) {
        console.error('Failed to auto-create application:', err);
        matchStatus = 'needs_review';
      }
    } else {
      matchStatus = 'unmatched';
    }

    const notifRecord: RecruitmentNotification = {
      id: `notif-${Date.now()}`,
      gmailMessageId: msgId,
      platform: 'jobstreet',
      extractedCompany: extracted.company,
      extractedPosition: extracted.position,
      extractedEventType: extracted.eventType,
      rawSubject: extracted.evidenceSnippet,
      evidenceSnippet: rawText.slice(0, 500),
      matchStatus,
      matchedApplication: targetAppId,
      confidence: extracted.confidence,
      created: new Date().toISOString(),
    };

    const activeUid = getActiveUserId();
    const nextList = [notifRecord, ...notifications];
    setNotifications(nextList);
    writeScopedJson(STORAGE_KEY_NOTIFS, nextList, undefined, activeUid);

    if (!isOfflineMode() && activeUid) {
      try {
        const { id: _tempId, created: _tempCreated, ...createPayload } = notifRecord;
        const savedRecord = await pb.collection('recruitment_notifications').create<RecruitmentNotification>({
          ...createPayload,
          isRead: false,
          owner: activeUid,
        });
        setNotifications((prev) => {
          const updated = prev.map((n) => (n.id === notifRecord.id ? savedRecord : n));
          writeScopedJson(STORAGE_KEY_NOTIFS, updated, undefined, activeUid);
          return updated;
        });
      } catch (err) {
        console.error('Failed to save recruitment notification to PocketBase:', err);
      }
    }

    return { notifRecord, extracted, matchStatus };
  };

  const deleteNotification = async (id: string) => {
    const activeUid = getActiveUserId();
    const updated = notifications.filter((n) => n.id !== id);
    setNotifications(updated);
    writeScopedJson(STORAGE_KEY_NOTIFS, updated, undefined, activeUid);

    if (!isOfflineMode() && activeUid && !id.startsWith('seed-') && !id.startsWith('notif-')) {
      try {
        await pb.collection('recruitment_notifications').delete(id);
      } catch (err) {
        console.error('Failed to delete notification:', err);
      }
    }
  };

  const markNotificationRead = async (id: string) => {
    const activeUid = getActiveUserId();
    const readAt = new Date().toISOString();
    const updated = notifications.map((n) => (n.id === id ? { ...n, isRead: true, readAt } : n));
    setNotifications(updated);
    writeScopedJson(STORAGE_KEY_NOTIFS, updated, undefined, activeUid);

    if (!isOfflineMode() && activeUid && !id.startsWith('seed-') && !id.startsWith('notif-')) {
      try {
        await pb.collection('recruitment_notifications').update(id, { isRead: true, readAt });
      } catch (err) {
        console.error('Failed to mark notification read:', err);
      }
    }
  };

  const connectGmailWithOAuth = async (): Promise<{
    connection: GmailConnection;
    syncedCount?: number;
  }> => {
    const activeUid = getActiveUserId();
    if (isOfflineMode() || !activeUid) {
      throw new Error('Masuk ke akun PocketBase terlebih dahulu untuk menghubungkan OAuth Gmail.');
    }

    const native = isNativePlatform();
    const initRes = (await pb.send('/api/junction/gmail/oauth/init', {
      method: 'POST',
      body: {
        pbBaseUrl: pb.baseUrl,
        returnOrigin: typeof window !== 'undefined' ? window.location.origin : '',
        platform: native ? 'capacitor' : 'web',
      },
    })) as { authUrl?: string };

    if (!initRes?.authUrl) {
      throw new Error('Server tidak mengembalikan URL otorisasi Gmail.');
    }

    if (native) {
      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => {
          window.removeEventListener('applyflow-gmail-oauth-callback', onDeepLink);
          reject(new Error('Waktu otorisasi Gmail habis. Silakan coba lagi.'));
        }, 120000);
        const onDeepLink = (ev: Event) => {
          const detail = (ev as CustomEvent<{ status?: string; message?: string }>).detail;
          window.clearTimeout(timeout);
          window.removeEventListener('applyflow-gmail-oauth-callback', onDeepLink);
          if (detail?.status === 'success') resolve();
          else reject(new Error(detail?.message || 'Otorisasi Gmail dibatalkan.'));
        };
        window.addEventListener('applyflow-gmail-oauth-callback', onDeepLink);
        void openExternalAuthUrl(initRes.authUrl!).catch((err) => {
          window.clearTimeout(timeout);
          window.removeEventListener('applyflow-gmail-oauth-callback', onDeepLink);
          reject(err);
        });
      });
    } else {
      const popup = window.open(
        initRes.authUrl,
        'applyflow-gmail-oauth',
        'width=540,height=680,menubar=no,toolbar=no,status=no'
      );
      if (!popup) {
        throw new Error('Pop-up otorisasi diblokir browser. Izinkan pop-up untuk situs ini lalu coba lagi.');
      }

      const expectedPbOrigin = (() => {
        try {
          return new URL(pb.baseUrl, window.location.origin).origin;
        } catch {
          return window.location.origin;
        }
      })();

      await new Promise<void>((resolve, reject) => {
        const cleanup = () => {
          window.removeEventListener('message', onMsg);
          window.clearInterval(pollClosed);
          window.clearTimeout(timeout);
        };
        const timeout = window.setTimeout(() => {
          cleanup();
          reject(new Error('Otorisasi Google Gmail kedaluwarsa.'));
        }, 120000);
        const pollClosed = window.setInterval(() => {
          if (popup.closed) {
            cleanup();
            reject(new Error('Jendela otorisasi Gmail ditutup sebelum selesai.'));
          }
        }, 600);
        const onMsg = (event: MessageEvent) => {
          if (event.origin !== window.location.origin && event.origin !== expectedPbOrigin) return;
          const payload = event.data as { type?: string; status?: string; message?: string } | null;
          if (!payload || payload.type !== 'applyflow-gmail-oauth') return;
          cleanup();
          if (payload.status === 'success') resolve();
          else reject(new Error(payload.message || 'Otorisasi Gmail gagal.'));
        };
        window.addEventListener('message', onMsg);
      });
    }

    await fetchAll();
    const conns = await pb.collection('gmail_connections').getList<GmailConnection>(1, 1, {
      sort: '-updated',
      requestKey: null,
    });
    const latestConn = conns.items[0] || DEFAULT_GMAIL;
    setGmailConnection(latestConn);
    writeScopedJson(STORAGE_KEY_GMAIL, latestConn, undefined, activeUid);

    try {
      const syncRes = (await pb.send('/api/junction/gmail/sync', { method: 'POST' })) as {
        syncedCount?: number;
      };
      await fetchAll();
      return { connection: latestConn, syncedCount: syncRes?.syncedCount || 0 };
    } catch {
      return { connection: latestConn, syncedCount: 0 };
    }
  };

  const triggerGmailSync = async (): Promise<{
    syncedCount: number;
    matchedCount: number;
    createdCount: number;
    lastSyncedAt?: string;
  }> => {
    if (isOfflineMode() || !pb.authStore.isValid) {
      throw new Error('Mode lokal aktif. Masuk ke server PocketBase untuk menyinkronkan Gmail.');
    }
    const res = (await pb.send('/api/junction/gmail/sync', {
      method: 'POST',
    })) as {
      syncedCount?: number;
      matchedCount?: number;
      createdCount?: number;
      lastSyncedAt?: string;
    };
    await fetchAll();
    return {
      syncedCount: res?.syncedCount || 0,
      matchedCount: res?.matchedCount || 0,
      createdCount: res?.createdCount || 0,
      lastSyncedAt: res?.lastSyncedAt,
    };
  };

  const disconnectGmail = async () => {
    const activeUid = getActiveUserId();
    setGmailConnection(DEFAULT_GMAIL);
    removeScopedKey(STORAGE_KEY_GMAIL, undefined, activeUid);
    if (!isOfflineMode() && activeUid) {
      await pb.send('/api/junction/gmail/disconnect', { method: 'POST' });
    }
  };

  return {
    notifications,
    gmailConnection,
    loading,
    updateGmailSetting,
    processRawNotificationText,
    deleteNotification,
    markNotificationRead,
    connectGmailWithOAuth,
    triggerGmailSync,
    disconnectGmail,
    reload: fetchAll,
  };
}

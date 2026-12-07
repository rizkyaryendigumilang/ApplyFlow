import { useState, useEffect, useCallback } from 'react';
import { pb, isOfflineMode } from '../lib/pocketbase';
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
  const [notifications, setNotifications] = useState<RecruitmentNotification[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_NOTIFS);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [gmailConnection, setGmailConnection] = useState<GmailConnection>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_GMAIL);
      return saved ? JSON.parse(saved) : DEFAULT_GMAIL;
    } catch {
      return DEFAULT_GMAIL;
    }
  });

  const [loading, setLoading] = useState(false);

  const fetchAll = useCallback(async () => {
    if (isOfflineMode() || !pb.authStore.isValid) return;
    setLoading(true);
    try {
      const [notifs, conns] = await Promise.all([
        pb.collection('recruitment_notifications').getFullList<RecruitmentNotification>({ sort: '-created' }),
        pb.collection('gmail_connections').getFullList<GmailConnection>({ limit: 1 }),
      ]);
      setNotifications(notifs);
      localStorage.setItem(STORAGE_KEY_NOTIFS, JSON.stringify(notifs));
      if (conns.length > 0) {
        setGmailConnection(conns[0]);
        localStorage.setItem(STORAGE_KEY_GMAIL, JSON.stringify(conns[0]));
      }
    } catch (err) {
      console.warn('Could not load recruitment notifications:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const updateGmailSetting = async (autoCreate: boolean) => {
    const updated = { ...gmailConnection, autoCreateApplication: autoCreate };
    setGmailConnection(updated);
    localStorage.setItem(STORAGE_KEY_GMAIL, JSON.stringify(updated));

    if (!isOfflineMode() && pb.authStore.isValid && !gmailConnection.id.startsWith('gmail-conn-')) {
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

    const nextList = [notifRecord, ...notifications];
    setNotifications(nextList);
    localStorage.setItem(STORAGE_KEY_NOTIFS, JSON.stringify(nextList));

    if (!isOfflineMode() && pb.authStore.isValid) {
      try {
        const { id: _tempId, created: _tempCreated, ...createPayload } = notifRecord;
        const savedRecord = await pb.collection('recruitment_notifications').create<RecruitmentNotification>({
          ...createPayload,
          isRead: false,
          owner: pb.authStore.model?.id,
        });
        setNotifications(prev => {
          const updated = prev.map(n => (n.id === notifRecord.id ? savedRecord : n));
          localStorage.setItem(STORAGE_KEY_NOTIFS, JSON.stringify(updated));
          return updated;
        });
      } catch (err) {
        console.error('Failed to save recruitment notification to PocketBase:', err);
      }
    }

    return { notifRecord, extracted, matchStatus };
  };

  const deleteNotification = async (id: string) => {
    const updated = notifications.filter(n => n.id !== id);
    setNotifications(updated);
    localStorage.setItem(STORAGE_KEY_NOTIFS, JSON.stringify(updated));

    if (!isOfflineMode() && pb.authStore.isValid && !id.startsWith('seed-') && !id.startsWith('notif-')) {
      try {
        await pb.collection('recruitment_notifications').delete(id);
      } catch (err) {
        console.error('Failed to delete notification:', err);
      }
    }
  };

  const markNotificationRead = async (id: string) => {
    const readAt = new Date().toISOString();
    const updated = notifications.map(n => (n.id === id ? { ...n, isRead: true, readAt } : n));
    setNotifications(updated);
    localStorage.setItem(STORAGE_KEY_NOTIFS, JSON.stringify(updated));

    if (!isOfflineMode() && pb.authStore.isValid && !id.startsWith('seed-') && !id.startsWith('notif-')) {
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
    if (isOfflineMode() || !pb.authStore.isValid) {
      throw new Error('Masuk ke akun PocketBase terlebih dahulu untuk menghubungkan OAuth Gmail.');
    }

    const authResult = await pb.collection('users').authWithOAuth2({
      provider: 'google',
      scopes: ['https://www.googleapis.com/auth/gmail.readonly'],
    });
    const meta = (authResult?.meta || {}) as {
      email?: string;
      accessToken?: string;
      refreshToken?: string;
      expiry?: string;
    };

    if (!meta.accessToken && !meta.refreshToken) {
      throw new Error(
        'Google OAuth2 tidak mengembalikan token Gmail. Pastikan provider Google aktif dan Google Client ID dikonfigurasi di Admin PocketBase.'
      );
    }

    const saved = (await pb.send('/api/junction/gmail/connect', {
      method: 'POST',
      body: {
        email: meta.email || (pb.authStore.model?.email as string) || '',
        accessToken: meta.accessToken || '',
        refreshToken: meta.refreshToken || '',
        tokenExpiry: meta.expiry || '',
        autoCreateApplication: gmailConnection.autoCreateApplication ?? true,
      },
    })) as GmailConnection;

    setGmailConnection(saved);
    localStorage.setItem(STORAGE_KEY_GMAIL, JSON.stringify(saved));

    try {
      const syncRes = (await pb.send('/api/junction/gmail/sync', { method: 'POST' })) as {
        syncedCount?: number;
        lastSyncedAt?: string;
      };
      await fetchAll();
      return { connection: saved, syncedCount: syncRes?.syncedCount || 0 };
    } catch {
      return { connection: saved, syncedCount: 0 };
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
    setGmailConnection(DEFAULT_GMAIL);
    localStorage.removeItem(STORAGE_KEY_GMAIL);
    if (!isOfflineMode() && pb.authStore.isValid) {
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

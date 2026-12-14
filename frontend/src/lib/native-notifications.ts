import { Capacitor } from '@capacitor/core';
import type { Interview } from './pb-types';

const SCHEDULED_STORAGE_KEY = 'applyflow_scheduled_interview_notif_ids_v1';

export interface NotificationPermissionResult {
  granted: boolean;
  channel: 'capacitor-native' | 'web-notification' | 'unsupported';
  message: string;
}

function stableNumericId(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return (Math.abs(hash) % 2147480000) + 1;
}

export async function requestInterviewNotificationPermission(): Promise<NotificationPermissionResult> {
  if (Capacitor.isNativePlatform()) {
    try {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      const status = await LocalNotifications.requestPermissions();
      const granted = status.display === 'granted';
      return {
        granted,
        channel: 'capacitor-native',
        message: granted
          ? 'Izin notifikasi lokal perangkat aktif (Android/iOS).'
          : 'Izin notifikasi perangkat ditolak oleh sistem.',
      };
    } catch (err) {
      return {
        granted: false,
        channel: 'capacitor-native',
        message: err instanceof Error ? err.message : 'Gagal meminta izin LocalNotifications.',
      };
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    try {
      const perm =
        Notification.permission === 'granted'
          ? 'granted'
          : await Notification.requestPermission();
      return {
        granted: perm === 'granted',
        channel: 'web-notification',
        message:
          perm === 'granted'
            ? 'Notifikasi browser Web Push lokal aktif.'
            : 'Izin notifikasi browser belum diberikan.',
      };
    } catch {
      return {
        granted: false,
        channel: 'web-notification',
        message: 'Tidak dapat meminta izin notifikasi browser.',
      };
    }
  }

  return {
    granted: false,
    channel: 'unsupported',
    message: 'Browser/lingkungan ini tidak mendukung Web Notification API.',
  };
}

export async function syncInterviewReminders(
  interviews: Interview[],
  enabled: boolean,
  leadHours = 24
): Promise<number> {
  if (!enabled) {
    if (Capacitor.isNativePlatform()) {
      try {
        const { LocalNotifications } = await import('@capacitor/local-notifications');
        const pending = await LocalNotifications.getPending();
        if (pending.notifications.length > 0) {
          await LocalNotifications.cancel({ notifications: pending.notifications });
        }
      } catch {
        // ignore native cleanup failures
      }
    }
    return 0;
  }

  const now = Date.now();
  const leadMs = Math.max(1, leadHours) * 3600 * 1000;
  const upcoming = (interviews || []).filter((iv) => {
    if (iv.status === 'Cancelled' || !iv.scheduledAt) return false;
    const ms = Date.parse(iv.scheduledAt);
    return !Number.isNaN(ms) && ms > now;
  });

  if (Capacitor.isNativePlatform()) {
    try {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') return 0;

      const pending = await LocalNotifications.getPending();
      if (pending.notifications.length > 0) {
        await LocalNotifications.cancel({ notifications: pending.notifications });
      }

      const toSchedule = upcoming
        .map((iv) => {
          const triggerAt = Math.max(now + 15000, Date.parse(iv.scheduledAt) - leadMs);
          if (triggerAt <= now) return null;
          return {
            id: stableNumericId(iv.id),
            title: `Pengingat Interview: ${iv.round || 'Tahap Seleksi'}`,
            body: `${iv.interviewType || 'Wawancara'} terjadwal pada ${iv.scheduledAt.slice(0, 16).replace('T', ' ')}`,
            schedule: { at: new Date(triggerAt) },
            extra: { interviewId: iv.id },
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, 20);

      if (toSchedule.length > 0) {
        await LocalNotifications.schedule({ notifications: toSchedule });
      }
      return toSchedule.length;
    } catch {
      return 0;
    }
  }

  // Browser Web Notification fallback for imminent interviews within the configured lead window
  if (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted'
  ) {
    let notifiedIds: string[] = [];
    try {
      const raw = sessionStorage.getItem(SCHEDULED_STORAGE_KEY);
      notifiedIds = raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      notifiedIds = [];
    }

    let triggered = 0;
    for (const iv of upcoming) {
      const diff = Date.parse(iv.scheduledAt) - now;
      if (diff <= leadMs && !notifiedIds.includes(iv.id)) {
        try {
          new Notification(`Pengingat Interview (${iv.round || 'Mendatang'})`, {
            body: `Jadwal: ${iv.scheduledAt.slice(0, 16).replace('T', ' ')} · ${iv.meetingPlatform || iv.interviewType || 'Siapkan diri Anda'}`,
          });
          notifiedIds.push(iv.id);
          triggered++;
        } catch {
          // ignore web notification errors
        }
      }
    }
    try {
      sessionStorage.setItem(SCHEDULED_STORAGE_KEY, JSON.stringify(notifiedIds.slice(-40)));
    } catch {
      // ignore storage errors
    }
    return triggered;
  }

  return 0;
}

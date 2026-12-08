import type { Application, Interview, JobLead } from './pb-types';
import { daysSince } from './utils';
import { pb } from './pocketbase';

export interface TelegramConfig {
  chatId: string;
  botToken?: string;
  webhookUrl?: string;
  notifyDailyMorningBriefing?: boolean;
  notifyOnInterview?: boolean;
  notifyOnStatusChange?: boolean;
  notifyOnGhostingWarning?: boolean;
  notifyOnHighFitLead?: boolean;
}

export function generateMorningBriefingText({
  applications,
  interviews,
  leads = [],
  candidateName = 'Kandidat',
}: {
  applications: Application[];
  interviews: Interview[];
  leads?: JobLead[];
  candidateName?: string;
}): string {
  const today = new Date();
  const dateStr = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(today);

  // Pipeline Counts
  const activeApps = applications.filter((a) => !['Rejected', 'Ghosted'].includes(a.status));
  const viewedApps = applications.filter((a) => a.status === 'Viewed');
  const interviewApps = applications.filter((a) => a.status === 'Interview');
  const offerApps = applications.filter((a) => a.status === 'Offer');

  // Upcoming Interviews (next 48 hours or scheduled)
  const upcomingInterviews = interviews
    .filter((i) => i.status === 'Scheduled' && i.scheduledAt)
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())
    .slice(0, 3)
    .map((i) => {
      const app = applications.find((a) => a.id === i.application);
      const interviewDate = new Date(i.scheduledAt);
      const timeStr = interviewDate.toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta',
      });
      const dayStr = new Intl.DateTimeFormat('id-ID', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      }).format(interviewDate);
      return `• <b>${app?.company || 'Perusahaan'}</b>: ${i.round}\n  ⏰ <i>${dayStr} · ${timeStr} WIB</i>`;
    });

  // Follow-ups due & Anti-Ghosting alerts
  const todayTimestamp = today.setHours(0, 0, 0, 0);
  const dueFollowups = applications
    .filter((a) => {
      if (['Rejected', 'Ghosted'].includes(a.status)) return false;
      if (a.nextFollowUp) {
        return new Date(a.nextFollowUp).getTime() <= Date.now();
      }
      return daysSince(a.sentAt) >= 14;
    })
    .slice(0, 3)
    .map((a) => {
      const days = daysSince(a.sentAt);
      const reason = a.nextFollowUp && new Date(a.nextFollowUp).getTime() <= Date.now()
        ? 'Jadwal follow-up jatuh tempo'
        : `${days} hari tanpa kabar (Waspada Ghosting)`;
      return `• <b>${a.company}</b> (${a.position})\n  ⚠️ <i>${reason}</i>`;
    });

  // Hot AI Job Hunter Leads (High match score >= 80%)
  const hotLeads = leads
    .filter((l) => l.matchScore && l.matchScore >= 80 && ['inbox', 'triage_passed', 'shortlisted'].includes(l.status))
    .slice(0, 2)
    .map((l) => `• <b>${l.title}</b> @ ${l.company} (Match: ${l.matchScore}%)`);

  // Format message using Telegram HTML
  let msg = `🌅 <b>JUNCTION MORNING CAREER BRIEFING</b>\n`;
  msg += `📅 <code>${dateStr}</code>\n`;
  msg += `Halo <b>${candidateName}</b>, berikut ringkasan status pencarian kerja Anda pagi ini:\n\n`;

  msg += `📊 <b>Status Pipeline Aktif:</b>\n`;
  msg += `• Aktif: <b>${activeApps.length}</b> lamaran\n`;
  msg += `• Dilihat HRD (Viewed): <b>${viewedApps.length}</b>\n`;
  msg += `• Tahap Interview: <b>${interviewApps.length}</b>\n`;
  msg += `• Penawaran (Offer): <b>${offerApps.length}</b>\n\n`;

  if (upcomingInterviews.length > 0) {
    msg += `🎯 <b>Jadwal Interview Mendatang:</b>\n`;
    msg += upcomingInterviews.join('\n') + '\n\n';
  } else {
    msg += `🎯 <b>Jadwal Interview:</b>\n<i>Tidak ada jadwal wawancara untuk 48 jam ke depan.</i>\n\n`;
  }

  if (dueFollowups.length > 0) {
    msg += `⏳ <b>Tindakan Follow-Up & Anti-Ghosting:</b>\n`;
    msg += dueFollowups.join('\n') + '\n\n';
  }

  if (hotLeads.length > 0) {
    msg += `🎯 <b>Rekomendasi Lowongan Terpilih (&gt;80% Cocok):</b>\n`;
    msg += hotLeads.join('\n') + '\n\n';
  }

  msg += `💡 <i>Catatan: Mengirimkan pesan tindak lanjut secara santun 5-7 hari setelah melamar terbukti meningkatkan respons rekruter.</i>\n\n`;
  const basePath = (
    ((import.meta as { env?: { BASE_URL?: string } })?.env?.BASE_URL || '/')
  ).replace(/\/?$/, '/');
  const appOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}${basePath}`
      : 'http://localhost:5173/';
  msg += `🔗 <a href="${appOrigin}">Buka Junction Career CRM</a>`;

  return msg;
}

export interface TelegramServerConfig {
  telegramChatId: string;
  telegramBotConfigured: boolean;
  notifyDailyBriefing?: boolean;
  notifyOnInterview?: boolean;
  notifyOnStatusChange?: boolean;
  notifyOnGhostingWarning?: boolean;
  notifyOnHighFitLead?: boolean;
}

export async function fetchTelegramServerConfig(): Promise<TelegramServerConfig | null> {
  if (!pb.authStore?.isValid || !pb.authStore.token) return null;
  try {
    return await pb.send<TelegramServerConfig>('/api/junction/telegram/config', {
      method: 'GET',
    });
  } catch {
    return null;
  }
}

export async function saveTelegramServerConfig(payload: {
  telegramChatId?: string;
  telegramBotToken?: string;
  clearBotToken?: boolean;
  notifyDailyBriefing?: boolean;
  notifyOnInterview?: boolean;
  notifyOnStatusChange?: boolean;
  notifyOnGhostingWarning?: boolean;
  notifyOnHighFitLead?: boolean;
}): Promise<TelegramServerConfig & { success: boolean }> {
  return pb.send<TelegramServerConfig & { success: boolean }>('/api/junction/telegram/config', {
    method: 'POST',
    body: payload,
  });
}

export async function sendTelegramMessage({
  chatId,
  botToken,
  text,
  parseMode = 'HTML',
}: {
  chatId: string;
  botToken?: string;
  text: string;
  parseMode?: 'HTML' | 'Markdown';
}): Promise<{ success: boolean; message: string }> {
  if (!chatId.trim()) {
    return { success: false, message: 'Telegram Chat ID belum diisi.' };
  }

  const trimmedToken = botToken && botToken.trim() !== '[CONFIGURED]' ? botToken.trim() : '';

  // 1. Authenticated users must dispatch strictly through PocketBase proxy (Zero-Token Leakage)
  if (pb.authStore?.isValid && pb.authStore.token) {
    try {
      const res = await fetch('/api/junction/telegram/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${pb.authStore.token}`,
        },
        body: JSON.stringify({
          chatId: chatId.trim(),
          ...(trimmedToken ? { botToken: trimmedToken } : {}),
          message: text,
          parseMode,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        return {
          success: true,
          message: `Pesan berhasil dikirim via proxy server ke Chat ID ${chatId} (ID: ${data.messageId || 'OK'})`,
        };
      }
      return {
        success: false,
        message: data.message || `Gagal mengirim lewat server proxy (HTTP ${res.status})`,
      };
    } catch (err) {
      return {
        success: false,
        message: `Proxy server Telegram tidak dapat dihubungi: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  // 2. Standalone / offline preview fallback with transient in-memory token only
  if (trimmedToken) {
    try {
      const tgRes = await fetch(`https://api.telegram.org/bot${trimmedToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId.trim(),
          text,
          parse_mode: parseMode,
          disable_web_page_preview: true,
        }),
      });

      const tgData = await tgRes.json();
      if (tgData.ok) {
        return {
          success: true,
          message: `Berhasil terkirim (Mode Offline Preview, Message ID: ${tgData.result?.message_id})`,
        };
      }
      return {
        success: false,
        message: `Telegram API error: ${tgData.description || 'Gagal mengirim pesan'}`,
      };
    } catch (err) {
      return {
        success: false,
        message: `Koneksi ke api.telegram.org gagal: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  // 3. Fallback demo simulation if running local without external bot token
  return {
    success: true,
    message: `[Mode Simulasi] Briefing siap dikirim ke Chat ID ${chatId}. Masuk ke akun PocketBase untuk enkripsi AES-256 dan pengiriman via proxy server.`,
  };
}

export async function sendMorningBriefingNow({
  config,
  applications,
  interviews,
  leads = [],
  candidateName,
}: {
  config: TelegramConfig;
  applications: Application[];
  interviews: Interview[];
  leads?: JobLead[];
  candidateName?: string;
}): Promise<{ success: boolean; message: string }> {
  if (!config.chatId) {
    return { success: false, message: 'Silakan isi Telegram Chat ID terlebih dahulu.' };
  }

  const messageText = generateMorningBriefingText({
    applications,
    interviews,
    leads,
    candidateName,
  });

  return sendTelegramMessage({
    chatId: config.chatId,
    botToken: config.botToken,
    text: messageText,
    parseMode: 'HTML',
  });
}

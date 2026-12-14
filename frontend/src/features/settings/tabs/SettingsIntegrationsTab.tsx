import { useEffect, useState } from 'react';
import { Calendar, Check, Copy, Download, Lock, Mail, RefreshCw, Send, Smartphone, Trash2 } from 'lucide-react';
import { isOfflineMode } from '../../../lib/pocketbase';
import { fetchOrRotateCalendarToken } from '../../../lib/ai-server-assist';
import { useRecruitmentNotifications } from '../../../hooks/useRecruitmentNotifications';
import type { Application, Interview } from '../../../lib/pb-types';
import type { CRMPreferences } from '../../../hooks/usePreferences';
import { exportInterviewsToICS, triggerDownload } from '../../../lib/data-transfer';
import {
  fetchTelegramServerConfig,
  saveTelegramServerConfig,
  sendMorningBriefingNow,
  sendTelegramMessage,
} from '../../../lib/telegram-briefing';

interface SettingsIntegrationsTabProps {
  applications: Application[];
  interviews: Interview[];
  preferences: CRMPreferences;
  updatePreferences: (updates: Partial<CRMPreferences>) => void;
  accountName: string;
}

export function SettingsIntegrationsTab({
  applications,
  interviews,
  preferences,
  updatePreferences,
  accountName,
}: SettingsIntegrationsTabProps) {
  const [telegramBotTokenInput, setTelegramBotTokenInput] = useState('');
  const [telegramTestStatus, setTelegramTestStatus] = useState<string | null>(null);
  const [isSavingTelegram, setIsSavingTelegram] = useState(false);
  const [isSyncingGmail, setIsSyncingGmail] = useState(false);
  const [gmailSyncStatus, setGmailSyncStatus] = useState<string | null>(null);
  const [webcalCopied, setWebcalCopied] = useState(false);
  const [webcalFeedUrl, setWebcalFeedUrl] = useState('');
  const [webcalLoading, setWebcalLoading] = useState(false);
  const [webcalError, setWebcalError] = useState('');
  const {
    gmailConnection,
    notifications,
    connectGmailWithOAuth,
    triggerGmailSync,
    disconnectGmail,
    updateGmailSetting,
    reload,
  } = useRecruitmentNotifications();
  const isGmailConnected = Boolean(
    gmailConnection.email && !gmailConnection.id.startsWith('gmail-conn-')
  );

  useEffect(() => {
    if (isOfflineMode()) return;
    let active = true;
    fetchTelegramServerConfig().then((cfg) => {
      if (!active || !cfg) return;
      const nextChatId = cfg.telegramChatId || preferences.telegramChatId;
      const nextConfigured = Boolean(cfg.telegramBotConfigured);
      if (
        nextChatId === preferences.telegramChatId &&
        nextConfigured === Boolean(preferences.telegramBotConfigured)
      ) {
        return;
      }
      updatePreferences({
        telegramChatId: nextChatId,
        telegramBotConfigured: nextConfigured,
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSaveTelegramConfig = async () => {
    if (isOfflineMode()) {
      setTelegramTestStatus(
        'Mode offline aktif: token hanya disimpan sementara di memori sesi browser (tidak ditulis ke localStorage).'
      );
      return;
    }
    setIsSavingTelegram(true);
    try {
      const res = await saveTelegramServerConfig({
        telegramChatId: preferences.telegramChatId,
        telegramBotToken: telegramBotTokenInput.trim() || undefined,
        notifyDailyBriefing: preferences.notifyDailyMorningBriefing,
        notifyOnInterview: preferences.notifyOnInterview,
        notifyOnStatusChange: preferences.notifyOnStatusChange,
        notifyOnGhostingWarning: preferences.notifyOnGhostingWarning,
        notifyOnHighFitLead: preferences.notifyOnHighFitLead,
      });
      updatePreferences({
        telegramChatId: res.telegramChatId,
        telegramBotConfigured: res.telegramBotConfigured,
      });
      setTelegramBotTokenInput('');
      setTelegramTestStatus(
        'Konfigurasi Telegram berhasil disimpan terenkripsi (AES-256) di server.'
      );
    } catch (err) {
      setTelegramTestStatus(
        `Gagal menyimpan ke server: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setIsSavingTelegram(false);
    }
  };

  const handleClearServerToken = async () => {
    if (isOfflineMode()) {
      setTelegramBotTokenInput('');
      updatePreferences({ telegramBotConfigured: false });
      return;
    }
    setIsSavingTelegram(true);
    try {
      const res = await saveTelegramServerConfig({ clearBotToken: true });
      updatePreferences({ telegramBotConfigured: res.telegramBotConfigured });
      setTelegramBotTokenInput('');
      setTelegramTestStatus('Token pribadi Telegram telah dihapus dari server.');
    } catch (err) {
      setTelegramTestStatus(
        `Gagal menghapus token: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setIsSavingTelegram(false);
    }
  };

  const handleTestTelegram = async () => {
    if (!preferences.telegramChatId) {
      setTelegramTestStatus('Masukkan Telegram Chat ID terlebih dahulu.');
      return;
    }
    setTelegramTestStatus('Mengirim test ping ke Telegram...');
    try {
      const res = await sendTelegramMessage({
        chatId: preferences.telegramChatId,
        botToken: telegramBotTokenInput.trim() || undefined,
        text: `🔔 <b>ApplyFlow Career CRM · Test Ping</b>\nKoneksi Telegram berhasil terverifikasi untuk akun <b>${accountName}</b> pada <code>${new Date().toLocaleTimeString('id-ID')} WIB</code>.\nNotifikasi wawancara, status viewed HRD, dan morning briefing akan dikirimkan ke chat ini.`,
      });
      setTelegramTestStatus(res.message);
    } catch (err) {
      setTelegramTestStatus(
        `Gagal mengirim: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  };

  const handleSendMorningBriefing = async () => {
    if (!preferences.telegramChatId) {
      setTelegramTestStatus('Masukkan Telegram Chat ID terlebih dahulu.');
      return;
    }
    setTelegramTestStatus(
      'Menyiapkan dan mengirim Morning Career Briefing (08:30 WIB preview)...'
    );
    try {
      const res = await sendMorningBriefingNow({
        config: {
          chatId: preferences.telegramChatId,
          botToken: telegramBotTokenInput.trim() || undefined,
          notifyDailyMorningBriefing: preferences.notifyDailyMorningBriefing,
        },
        applications,
        interviews,
        candidateName: accountName,
      });
      setTelegramTestStatus(res.message);
    } catch (err) {
      setTelegramTestStatus(
        `Gagal mengirim briefing: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  };

  const handleConnectGmailOAuth = async () => {
    setIsSyncingGmail(true);
    setGmailSyncStatus('Membuka otorisasi Google OAuth (gmail.readonly)...');
    try {
      const res = await connectGmailWithOAuth();
      setGmailSyncStatus(
        `Terhubung ke ${res.connection.email}. ${res.syncedCount || 0} email rekrutmen baru disinkronkan.`
      );
    } catch (err) {
      setGmailSyncStatus(
        err instanceof Error ? err.message : 'Gagal menghubungkan Gmail OAuth.'
      );
    } finally {
      setIsSyncingGmail(false);
    }
  };

  const handleDisconnectGmail = async () => {
    setIsSyncingGmail(true);
    try {
      await disconnectGmail();
      setGmailSyncStatus('Koneksi Gmail telah diputuskan.');
    } finally {
      setIsSyncingGmail(false);
    }
  };

  const handleTriggerGmailSync = async () => {
    setIsSyncingGmail(true);
    setGmailSyncStatus(
      isGmailConnected
        ? 'Menyinkronkan inbox Gmail & JobStreet lewat PocketBase...'
        : 'Memeriksa data notifikasi dari PocketBase...'
    );
    try {
      if (isGmailConnected) {
        const res = await triggerGmailSync();
        setGmailSyncStatus(
          `Sinkronisasi selesai: ${res.syncedCount} notifikasi baru (${res.matchedCount} cocok ke pipeline, ${res.createdCount} lamaran dibuat otomatis).`
        );
      } else {
        await reload();
        setGmailSyncStatus(
          `Belum ada koneksi Gmail OAuth (${notifications.length} notifikasi tersimpan). Klik "Hubungkan Gmail (OAuth)" atau gunakan Recruitment Inbox untuk parsing manual.`
        );
      }
    } catch (err) {
      setGmailSyncStatus(
        `Gagal sinkronisasi: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setIsSyncingGmail(false);
    }
  };

  const handleExportICS = () => {
    const ics = exportInterviewsToICS(interviews, applications);
    const dateStr = new Date().toISOString().slice(0, 10);
    triggerDownload(ics, `junction-interviews-${dateStr}.ics`, 'text/calendar');
  };

  return (
    <div className="settings-panel">
      <div className="panel-title">
        <h2>Integrations & Alerts</h2>
        <p>Koneksi akun Gmail, bot notifikasi Telegram, dan kalender interview.</p>
      </div>

      {/* Gmail Sync Card */}
      <div className="settings-card">
        <div className="card-top-icon">
          <Mail size={18} />
          <div>
            <h3>Gmail & JobStreet Recruitment Sync</h3>
            <p className="setting-desc">
              Sinkronisasi email otomatis untuk mendeteksi status lamaran (Viewed, Screening, Interview).
            </p>
          </div>
        </div>

        <div className="integration-status-box">
          <div className={`status-indicator ${isGmailConnected ? 'connected' : ''}`}>
            <span className="status-dot" />
            <strong>
              {isGmailConnected
                ? `Terkoneksi: ${gmailConnection.email}`
                : 'Belum terhubung ke akun Gmail'}
            </strong>
          </div>
          <div className="integration-actions" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {!isGmailConnected ? (
              <button
                type="button"
                className="primary compact-btn"
                disabled={isSyncingGmail}
                onClick={handleConnectGmailOAuth}
              >
                <Mail size={12} />
                Hubungkan Gmail (OAuth)
              </button>
            ) : (
              <button
                type="button"
                className="secondary compact-btn"
                disabled={isSyncingGmail}
                onClick={handleDisconnectGmail}
              >
                <Trash2 size={12} />
                Putuskan
              </button>
            )}
            <button
              type="button"
              className="secondary compact-btn"
              disabled={isSyncingGmail}
              onClick={handleTriggerGmailSync}
            >
              <RefreshCw size={12} className={isSyncingGmail ? 'spin' : ''} />
              {isSyncingGmail
                ? 'Menyinkronkan...'
                : isGmailConnected
                ? 'Sinkronkan Gmail'
                : 'Muat Ulang Status'}
            </button>
          </div>
        </div>

        {gmailSyncStatus && <p className="status-msg">{gmailSyncStatus}</p>}

        <div className="setting-subrow">
          <label className="switch">
            <input
              type="checkbox"
              checked={preferences.autoSyncInbox}
              onChange={(e) => {
                updatePreferences({ autoSyncInbox: e.target.checked });
                void updateGmailSetting(e.target.checked);
              }}
            />
            <span className="slider round" />
          </label>
          <span>
            Otomatis buat lamaran baru jika terdeteksi notifikasi terverifikasi dari JobStreet
          </span>
        </div>
      </div>

      {/* Telegram Webhook & Daily Career Briefing Card */}
      <div className="settings-card" style={{ borderLeft: '3px solid #229ED9' }}>
        <div className="card-top-icon">
          <Smartphone size={18} style={{ color: '#229ED9' }} />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0 }}>Telegram Webhook & Daily Career Briefing</h3>
              <span
                style={{
                  font: "10px 'DM Mono'",
                  background: '#e0f2fe',
                  color: '#0284c7',
                  padding: '2px 8px',
                  borderRadius: '12px',
                }}
              >
                Mobile-First Alerts
              </span>
              {preferences.telegramBotConfigured && (
                <span
                  style={{
                    font: "10px 'DM Mono'",
                    background: '#dcfce7',
                    color: '#166534',
                    padding: '2px 8px',
                    borderRadius: '12px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <Lock size={10} /> Token AES-256 Tersimpan di Server
                </span>
              )}
            </div>
            <p className="setting-desc" style={{ marginTop: '4px' }}>
              Dapatkan <strong>Morning Career Briefing</strong> otomatis setiap pagi pukul 08:30 WIB langsung ke Telegram Anda. Token bot tidak pernah disimpan di <code>localStorage</code> browser.
            </p>
          </div>
        </div>

        <div className="form-grid-2" style={{ marginTop: '14px' }}>
          <label>
            Telegram Chat ID Anda <span style={{ color: '#b91c1c' }}>*</span>
            <input
              value={preferences.telegramChatId}
              onChange={(e) => updatePreferences({ telegramChatId: e.target.value })}
              placeholder="e.g. 123456789 (dapatkan via @userinfobot)"
            />
            <small className="field-hint">
              Ketik /start di bot telegram Anda, lalu salin User ID dari @userinfobot.
            </small>
          </label>

          <label>
            Custom Bot Token Telegram <span className="optional">(Opsional / Write-Only)</span>
            <input
              type="password"
              autoComplete="off"
              value={telegramBotTokenInput}
              onChange={(e) => setTelegramBotTokenInput(e.target.value)}
              placeholder={
                preferences.telegramBotConfigured
                  ? '[TERSIMPAN DI SERVER - isi untuk mengganti]'
                  : 'e.g. 123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ'
              }
            />
            <small className="field-hint">
              Dienkripsi AES-256 di server via proxy dan disembunyikan dari respons API.
            </small>
          </label>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px', marginBottom: '14px' }}>
          <button
            type="button"
            className="primary compact-btn"
            disabled={isSavingTelegram}
            onClick={handleSaveTelegramConfig}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Lock size={13} />
            {isSavingTelegram ? 'Menyimpan...' : 'Simpan ke Proxy Server'}
          </button>

          {preferences.telegramBotConfigured && (
            <button
              type="button"
              className="secondary compact-btn"
              disabled={isSavingTelegram}
              onClick={handleClearServerToken}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Trash2 size={13} /> Hapus Token Server
            </button>
          )}

          <button
            type="button"
            className="secondary compact-btn"
            onClick={handleTestTelegram}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Send size={13} /> Kirim Test Ping
          </button>

          <button
            type="button"
            className="primary compact-btn"
            onClick={handleSendMorningBriefing}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#1c6488' }}
          >
            <Send size={13} /> Kirim Morning Briefing Sekarang (08:30 WIB Preview)
          </button>
        </div>

        {telegramTestStatus && (
          <div
            style={{
              background: '#f0f9ff',
              border: '1px solid #bae6fd',
              padding: '10px 12px',
              borderRadius: '4px',
              fontSize: '12px',
              color: '#0369a1',
              marginBottom: '14px',
              lineHeight: 1.5,
            }}
          >
            {telegramTestStatus}
          </div>
        )}

        <div className="trigger-list">
          <label className="check-label">
            <input
              type="checkbox"
              checked={preferences.notifyDailyMorningBriefing}
              onChange={(e) => updatePreferences({ notifyDailyMorningBriefing: e.target.checked })}
            />
            <span>
              <strong>Daily Morning Briefing (Pukul 08:30 WIB)</strong>: Kirim ringkasan jadwal interview harian, reminder follow-up, dan rekomendasi lowongan
            </span>
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={preferences.notifyOnInterview}
              onChange={(e) => updatePreferences({ notifyOnInterview: e.target.checked })}
            />
            <span>Kirim alert seketika saat ada jadwal interview baru ditambahkan</span>
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={preferences.notifyOnStatusChange}
              onChange={(e) => updatePreferences({ notifyOnStatusChange: e.target.checked })}
            />
            <span>Kirim alert saat HRD melihat CV (Status berubah ke Viewed / Seen)</span>
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={preferences.notifyOnGhostingWarning}
              onChange={(e) => updatePreferences({ notifyOnGhostingWarning: e.target.checked })}
            />
            <span>Kirim alert peringatan anti-ghosting (14+ hari lamaran terabaikan tanpa kepastian)</span>
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={preferences.notifyOnHighFitLead}
              onChange={(e) => updatePreferences({ notifyOnHighFitLead: e.target.checked })}
            />
            <span>Kirim alert saat Job Hunter menemukan lowongan dengan kecocokan tinggi (&gt; 85% Fit Score)</span>
          </label>
        </div>
      </div>

      {/* Calendar & ICS Card */}
      <div className="settings-card">
        <div className="card-top-icon">
          <Calendar size={18} />
          <div>
            <h3>Sinkronisasi Kalender (ICS Feed)</h3>
            <p className="setting-desc">
              Ekspor jadwal wawancara ke Google Calendar, Apple Calendar, atau Outlook, atau buat URL feed WebCal live terautentikasi token.
            </p>
          </div>
        </div>

        <div className="integration-actions-row">
          <button type="button" className="primary compact-btn" onClick={handleExportICS}>
            <Download size={14} /> Download File .ICS ({interviews.length} Sesi Interview)
          </button>
          {!isOfflineMode() && (
            <>
              <button
                type="button"
                className="secondary compact-btn"
                disabled={webcalLoading}
                onClick={async () => {
                  setWebcalError('');
                  setWebcalLoading(true);
                  try {
                    const res = await fetchOrRotateCalendarToken('get', false);
                    setWebcalFeedUrl(res.feedUrl);
                    await navigator.clipboard?.writeText(res.feedUrl).catch(() => {});
                    setWebcalCopied(true);
                    setTimeout(() => setWebcalCopied(false), 2500);
                  } catch (err) {
                    setWebcalError(err instanceof Error ? err.message : 'Gagal membuat URL WebCal.');
                  } finally {
                    setWebcalLoading(false);
                  }
                }}
              >
                {webcalCopied ? <Check size={12} /> : <Copy size={12} />}{' '}
                {webcalLoading
                  ? 'Membuat Token...'
                  : webcalCopied
                  ? 'URL Feed Tersalin'
                  : 'Salin URL Feed Live'}
              </button>
              <button
                type="button"
                className="secondary compact-btn"
                disabled={webcalLoading}
                title="Putar token agar URL WebCal lama tidak lagi berlaku"
                onClick={async () => {
                  setWebcalError('');
                  setWebcalLoading(true);
                  try {
                    const res = await fetchOrRotateCalendarToken('get', true);
                    setWebcalFeedUrl(res.feedUrl);
                    await navigator.clipboard?.writeText(res.feedUrl).catch(() => {});
                    setWebcalCopied(true);
                    setTimeout(() => setWebcalCopied(false), 2500);
                  } catch (err) {
                    setWebcalError(err instanceof Error ? err.message : 'Gagal memutar token.');
                  } finally {
                    setWebcalLoading(false);
                  }
                }}
              >
                <RefreshCw size={12} /> Putar Token
              </button>
            </>
          )}
        </div>

        {webcalFeedUrl && (
          <div style={{ marginTop: 10 }}>
            <input
              type="text"
              readOnly
              value={webcalFeedUrl}
              onClick={(e) => (e.target as HTMLInputElement).select()}
              className="disabled-input"
              style={{ width: '100%', fontFamily: 'monospace', fontSize: 11 }}
              aria-label="Live WebCal Feed URL"
            />
          </div>
        )}
        {isOfflineMode() && (
          <p className="setting-desc" style={{ marginTop: 8 }}>
            Mode Lokal (Offline): WebCal live hanya aktif saat login Cloud; gunakan tombol Download File .ICS di atas.
          </p>
        )}
        {webcalError && (
          <div className="feedback-banner err" style={{ marginTop: 8 }}>
            {webcalError}
          </div>
        )}
      </div>
    </div>
  );
}

import { useState } from 'react';
import { Lock, LogIn, LogOut, MailCheck, ShieldCheck } from 'lucide-react';
import {
  clearSession,
  exitLocalMode,
  getSessionPersistenceMode,
  isOfflineMode,
  pb,
} from '../../../lib/pocketbase';

export function SettingsSecurityTab() {
  const offline = isOfflineMode();
  const persistenceMode = getSessionPersistenceMode();
  const isVerified = Boolean(pb.authStore.model?.verified);
  const userEmail = String(pb.authStore.model?.email || '');
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [sendingVerify, setSendingVerify] = useState(false);

  const persistenceLabel =
    persistenceMode === 'local'
      ? 'LocalStorage (Remember Me Aktif)'
      : persistenceMode === 'session'
      ? 'SessionStorage (Hanya Sesi Tab Ini)'
      : 'Local Storage Browser (::guest Offline)';

  const handleResendVerification = async () => {
    if (!userEmail) return;
    setSendingVerify(true);
    setVerifyMsg(null);
    try {
      await pb.collection('users').requestVerification(userEmail);
      setVerifyMsg(`Tautan verifikasi baru dikirim ke ${userEmail}.`);
    } catch (err) {
      setVerifyMsg(err instanceof Error ? err.message : 'Gagal mengirim email verifikasi.');
    } finally {
      setSendingVerify(false);
    }
  };

  return (
    <div className="settings-panel">
      <div className="panel-title">
        <h2>Security &amp; Privacy</h2>
        <p>Isolasi multi-tenant data, enkripsi token at-rest, dan kontrol sesi.</p>
      </div>

      <div className="settings-card">
        <div className="security-badge-grid">
          <div className="security-item">
            <ShieldCheck size={20} className="secure-icon" />
            <div>
              <strong>Multi-Tenant Data Isolation</strong>
              <p>
                Aturan keamanan SQLite PocketBase membatasi hak akses pada level baris:{' '}
                <code>owner = @request.auth.id</code>. Pengguna lain tidak dapat membaca lamaran atau token Anda.
              </p>
            </div>
          </div>

          <div className="security-item">
            <Lock size={20} className="secure-icon" />
            <div>
              <strong>Zero-Token Leakage Architecture</strong>
              <p>
                Token OAuth Gmail (<code>accessToken</code> &amp; <code>refreshToken</code>) serta{' '}
                <code>telegramBotToken</code> dienkripsi dengan AES-256 saat tersimpan di disk, diproksi lewat server, dan otomatis disaring dari respons HTTP maupun <code>localStorage</code>.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="settings-card">
        <h3>Sesi Pengguna Aktif</h3>
        <div className="session-info-table">
          <div className="session-row">
            <span>Status Autentikasi</span>
            <strong className={offline ? 'text-amber-600 dark:text-amber-400' : 'status-green'}>
              {offline ? 'Mode Lokal (Offline)' : 'PocketBase JWT Active'}
            </strong>
          </div>
          {!offline && (
            <div className="session-row">
              <span>Status Verifikasi Email</span>
              <strong className={isVerified ? 'status-green' : 'text-amber-600 dark:text-amber-400'}>
                {isVerified ? 'Terverifikasi' : 'Belum Diverifikasi'}
              </strong>
            </div>
          )}
          <div className="session-row">
            <span>User Record ID</span>
            <code>{pb.authStore.model?.id || 'offline-guest'}</code>
          </div>
          <div className="session-row">
            <span>Persistence Model</span>
            <strong>{persistenceLabel}</strong>
          </div>
        </div>

        {!offline && !isVerified && userEmail && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="secondary compact-btn"
              disabled={sendingVerify}
              onClick={() => void handleResendVerification()}
            >
              <MailCheck size={14} />{' '}
              {sendingVerify ? 'Mengirim...' : 'Kirim Ulang Email Verifikasi'}
            </button>
            {verifyMsg && <span className="text-xs text-zinc-500">{verifyMsg}</span>}
          </div>
        )}

        <div className="card-actions flex flex-wrap gap-2">
          {offline ? (
            <button type="button" className="primary compact-btn" onClick={exitLocalMode}>
              <LogIn size={14} /> Masuk ke Akun Cloud PocketBase
            </button>
          ) : (
            <button type="button" className="secondary compact-btn" onClick={clearSession}>
              <LogOut size={14} /> Tutup Sesi &amp; Keluar (Sign Out)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

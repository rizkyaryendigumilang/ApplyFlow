import { Lock, LogOut, ShieldCheck } from 'lucide-react';
import { clearSession, isOfflineMode, pb } from '../../../lib/pocketbase';

export function SettingsSecurityTab() {
  return (
    <div className="settings-panel">
      <div className="panel-title">
        <h2>Security & Privacy</h2>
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
            <strong className="status-green">
              {isOfflineMode() ? 'Offline Mode (Local Storage)' : 'PocketBase JWT Active'}
            </strong>
          </div>
          <div className="session-row">
            <span>User Record ID</span>
            <code>{pb.authStore.model?.id || 'offline-guest-001'}</code>
          </div>
          <div className="session-row">
            <span>Persistence Model</span>
            <strong>LocalStorage (Remember Me Enabled)</strong>
          </div>
        </div>

        <div className="card-actions">
          <button type="button" className="secondary compact-btn" onClick={clearSession}>
            <LogOut size={14} /> Tutup Sesi &amp; Keluar (Sign Out)
          </button>
        </div>
      </div>
    </div>
  );
}

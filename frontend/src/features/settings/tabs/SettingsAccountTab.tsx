import { useEffect, useState, type FormEvent } from 'react';
import { Printer } from 'lucide-react';
import { isOfflineMode, pb } from '../../../lib/pocketbase';
import type { CandidateProfile } from '../../../lib/pb-types';

interface SettingsAccountTabProps {
  profile: CandidateProfile;
  saveProfile: (updated: Partial<CandidateProfile>) => Promise<CandidateProfile>;
  accountName: string;
  setAccountName: (name: string) => void;
  accountEmail: string;
  userInitials: string;
  onOpenAtsResume: () => void;
}

export function SettingsAccountTab({
  profile,
  saveProfile,
  accountName,
  setAccountName,
  accountEmail,
  userInitials,
  onOpenAtsResume,
}: SettingsAccountTabProps) {
  const [accountHeadline, setAccountHeadline] = useState(profile.headline || '');
  const [accountPhone, setAccountPhone] = useState(profile.phone || '');
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  useEffect(() => {
    if (profile.headline) setAccountHeadline(profile.headline);
    if (profile.phone) setAccountPhone(profile.phone);
  }, [profile.headline, profile.phone]);

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 8) {
      setPasswordMsg({ type: 'err', text: 'Password baru minimal 8 karakter.' });
      return;
    }
    if (isOfflineMode()) {
      setPasswordMsg({
        type: 'err',
        text: 'Perubahan password memerlukan sesi login PocketBase aktif.',
      });
      return;
    }
    try {
      if (pb.authStore.model?.id) {
        await pb.collection('users').update(pb.authStore.model.id, {
          oldPassword,
          password: newPassword,
          passwordConfirm: newPassword,
        });
        setPasswordMsg({ type: 'ok', text: 'Password berhasil diubah di database.' });
        setOldPassword('');
        setNewPassword('');
      }
    } catch (err: unknown) {
      setPasswordMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memperbarui password.',
      });
    }
  };

  return (
    <div className="settings-panel">
      <div className="panel-title">
        <h2>Account & Profile</h2>
        <p>Identitas akun pengguna, kontak profesional, dan kredensial keamanan.</p>
      </div>

      <div className="settings-card">
        <h3>Informasi Profil</h3>
        <div className="profile-hero">
          <div className="profile-avatar-large">{userInitials}</div>
          <div>
            <button type="button" className="secondary compact-btn">
              Ubah Avatar
            </button>
            <p className="micro-note">Format JPG, PNG, atau WebP. Maks 2MB.</p>
          </div>
        </div>

        <div className="form-grid-2">
          <label>
            Nama Lengkap
            <input
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              onBlur={() => saveProfile({ fullName: accountName })}
              placeholder="e.g. Rizky Aryendi Gumilang"
            />
          </label>
          <label>
            Alamat Email
            <input value={accountEmail} disabled className="disabled-input" />
          </label>
        </div>

        <div className="form-grid-2">
          <label>
            Current Title / Headline
            <input
              value={accountHeadline}
              onChange={(e) => setAccountHeadline(e.target.value)}
              onBlur={() => saveProfile({ headline: accountHeadline })}
              placeholder="e.g. Senior DevOps & Cloud Platform Engineer"
            />
          </label>
          <label>
            No. Handphone / WhatsApp
            <input
              value={accountPhone}
              onChange={(e) => setAccountPhone(e.target.value)}
              onBlur={() => saveProfile({ phone: accountPhone })}
              placeholder="+62 812-xxxx-xxxx"
            />
          </label>
        </div>

        <label>
          Ringkasan Karir (Candidate Summary)
          <textarea
            rows={3}
            value={profile.experienceSummary || ''}
            onChange={(e) => saveProfile({ experienceSummary: e.target.value })}
            placeholder="Ringkasan pengalaman teknis Anda untuk prompt AI Job Hunter..."
          />
        </label>
      </div>

      {/* Harvard ATS Master Resume Card */}
      <div className="settings-card">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <span className="eyebrow" style={{ marginBottom: 4 }}>
              RESUME MASTER ATS
            </span>
            <h3 className="mt-1 mb-1.5">
              1-Click Printable ATS Resume (Harvard Standard)
            </h3>
            <p className="setting-desc max-w-[600px] m-0">
              Format seluruh profil, pengalaman, dan keahlian Anda ke dalam template resume Harvard/Tech 1 kolom siap cetak atau ekspor PDF dengan skor lolos parsing ATS 100%.
            </p>
          </div>
          <button
            type="button"
            className="primary compact-btn inline-flex items-center gap-1.5"
            onClick={onOpenAtsResume}
          >
            <Printer size={14} /> Buka Harvard ATS Formatter
          </button>
        </div>
      </div>

      <div className="settings-card">
        <h3>Keamanan & Ubah Password</h3>
        <form onSubmit={handlePasswordChange}>
          <div className="form-grid-2">
            <label>
              Password Lama
              <input
                type="password"
                autoComplete="current-password"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                placeholder="••••••••"
              />
            </label>
            <label>
              Password Baru
              <input
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
              />
            </label>
          </div>

          {passwordMsg && <div className={`feedback-banner ${passwordMsg.type}`}>{passwordMsg.text}</div>}

          <div className="card-actions">
            <button type="submit" className="primary compact-btn">
              Perbarui Password
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

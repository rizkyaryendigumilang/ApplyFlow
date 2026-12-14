import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ExternalLink, FileText, Printer, Star, Trash2, Upload } from 'lucide-react';
import { getActiveUserId, isOfflineMode, pb } from '../../../lib/pocketbase';
import { scopedStorageKey } from '../../../lib/storage-scope';
import { extractCvDocumentText } from '../../../lib/cv-file-extractor';
import type { CandidateProfile, CVArtifact } from '../../../lib/pb-types';

const AVATAR_PREVIEW_BASE_KEY = 'applyflow_avatar_preview';

interface SettingsAccountTabProps {
  profile: CandidateProfile;
  saveProfile: (updated: Partial<CandidateProfile>) => Promise<CandidateProfile>;
  accountName: string;
  setAccountName: (name: string) => void;
  accountEmail: string;
  userInitials: string;
  onOpenAtsResume: () => void;
  cvs?: CVArtifact[];
  onUploadCvFile?: (params: {
    file: File;
    version: string;
    label: string;
    targetRole?: string;
    isMaster?: boolean;
    extractedText?: string;
  }) => Promise<CVArtifact>;
  onSaveCvArtifact?: (data: Partial<CVArtifact> & { id?: string }) => Promise<CVArtifact>;
  onDeleteCvArtifact?: (id: string) => Promise<void>;
  getCvFileUrl?: (cv: CVArtifact) => string;
}

export function SettingsAccountTab({
  profile,
  saveProfile,
  accountName,
  setAccountName,
  accountEmail,
  userInitials,
  onOpenAtsResume,
  cvs = [],
  onUploadCvFile,
  onSaveCvArtifact,
  onDeleteCvArtifact,
  getCvFileUrl,
}: SettingsAccountTabProps) {
  const [accountHeadline, setAccountHeadline] = useState(profile.headline || '');
  const [accountPhone, setAccountPhone] = useState(profile.phone || '');
  const [experienceSummaryDraft, setExperienceSummaryDraft] = useState(
    profile.experienceSummary || ''
  );
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [avatarUrl, setAvatarUrl] = useState<string>(() => {
    if (pb.authStore.isValid && pb.authStore.model?.avatar) {
      try {
        return pb.files.getUrl(pb.authStore.model, String(pb.authStore.model.avatar));
      } catch {
        // fallback below
      }
    }
    try {
      return localStorage.getItem(scopedStorageKey(AVATAR_PREVIEW_BASE_KEY, getActiveUserId())) || '';
    } catch {
      return '';
    }
  });
  const [avatarMsg, setAvatarMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [cvVersionInput, setCvVersionInput] = useState('');
  const [cvLabelInput, setCvLabelInput] = useState('');
  const [cvUploadMsg, setCvUploadMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isUploadingCv, setIsUploadingCv] = useState(false);
  const [confirmDeleteCvId, setConfirmDeleteCvId] = useState<string | null>(null);
  const cvFileInputRef = useRef<HTMLInputElement>(null);

  const handleCvFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadCvFile) return;

    setIsUploadingCv(true);
    setCvUploadMsg(null);
    try {
      const { text, note } = await extractCvDocumentText(file);
      const baseName = file.name.replace(/\.[^.]+$/, '');
      const version = cvVersionInput.trim() || `CV-${Date.now().toString(36).toUpperCase()}`;
      const label = cvLabelInput.trim() || baseName.slice(0, 100);
      await onUploadCvFile({
        file,
        version,
        label,
        targetRole: profile.targetRoles?.[0] || profile.headline || '',
        isMaster: cvs.length === 0,
        extractedText: text,
      });
      setCvVersionInput('');
      setCvLabelInput('');
      setCvUploadMsg({ type: 'ok', text: `CV "${label}" (${version}) berhasil disimpan. ${note}` });
    } catch (err) {
      setCvUploadMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengunggah dokumen CV.',
      });
    } finally {
      setIsUploadingCv(false);
    }
  };

  useEffect(() => {
    setAccountHeadline(profile.headline || '');
    setAccountPhone(profile.phone || '');
    setExperienceSummaryDraft(profile.experienceSummary || '');
  }, [profile.headline, profile.phone, profile.experienceSummary]);

  const handleAvatarFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setAvatarMsg(null);
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setAvatarMsg({ type: 'err', text: 'Format harus JPG, PNG, atau WebP.' });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setAvatarMsg({ type: 'err', text: 'Ukuran foto maksimal 2MB.' });
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const uid = getActiveUserId();
      if (!isOfflineMode() && uid) {
        const formData = new FormData();
        formData.append('avatar', file);
        const updated = await pb.collection('users').update(uid, formData);
        const remoteUrl = updated.avatar ? pb.files.getUrl(updated, String(updated.avatar)) : '';
        if (remoteUrl) setAvatarUrl(remoteUrl);
        setAvatarMsg({ type: 'ok', text: 'Foto profil berhasil diunggah ke akun Cloud Anda.' });
      } else {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
          reader.readAsDataURL(file);
        });
        setAvatarUrl(dataUrl);
        try {
          localStorage.setItem(scopedStorageKey(AVATAR_PREVIEW_BASE_KEY, null), dataUrl);
        } catch {
          // ignore storage quota overflow
        }
        setAvatarMsg({ type: 'ok', text: 'Avatar lokal diperbarui di browser.' });
      }
    } catch (err: unknown) {
      setAvatarMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memperbarui avatar.',
      });
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);
    if (!newPassword || newPassword.length < 10) {
      setPasswordMsg({ type: 'err', text: 'Password baru minimal 10 karakter.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordMsg({ type: 'err', text: 'Konfirmasi password baru tidak cocok.' });
      return;
    }
    if (isOfflineMode()) {
      setPasswordMsg({
        type: 'err',
        text: 'Perubahan password memerlukan sesi login PocketBase aktif.',
      });
      return;
    }
    if (!oldPassword) {
      setPasswordMsg({
        type: 'err',
        text: 'Masukkan password lama saat ini (atau gunakan Lupa Kata Sandi untuk akun OAuth).',
      });
      return;
    }
    try {
      if (pb.authStore.model?.id) {
        await pb.collection('users').update(pb.authStore.model.id, {
          oldPassword,
          password: newPassword,
          passwordConfirm: confirmNewPassword,
        });
        await pb.collection('users').authWithPassword(accountEmail, newPassword);
        setPasswordMsg({ type: 'ok', text: 'Password berhasil diubah dan sesi diperbarui.' });
        setOldPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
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
        <h2>Account &amp; Profile</h2>
        <p>Identitas akun pengguna, kontak profesional, dan kredensial keamanan.</p>
      </div>

      <div className="settings-card">
        <h3>Informasi Profil</h3>
        <div className="profile-hero">
          <div className="profile-avatar-large overflow-hidden">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={accountName || 'Avatar'}
                className="w-full h-full object-cover rounded-full"
              />
            ) : (
              userInitials
            )}
          </div>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => void handleAvatarFileChange(e)}
            />
            <button
              type="button"
              className="secondary compact-btn"
              disabled={isUploadingAvatar}
              onClick={() => fileInputRef.current?.click()}
            >
              {isUploadingAvatar ? 'Mengunggah...' : 'Ubah Avatar'}
            </button>
            <p className="micro-note">Format JPG, PNG, atau WebP. Maks 2MB.</p>
            {avatarMsg && (
              <div className={`feedback-banner ${avatarMsg.type} mt-2`}>{avatarMsg.text}</div>
            )}
          </div>
        </div>

        <div className="form-grid-2">
          <label>
            Nama Lengkap
            <input
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              onBlur={() => {
                void saveProfile({ fullName: accountName });
                const uid = getActiveUserId();
                if (!isOfflineMode() && uid && accountName.trim()) {
                  void pb
                    .collection('users')
                    .update(uid, { displayName: accountName.trim(), name: accountName.trim() })
                    .catch(() => {});
                }
              }}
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
            value={experienceSummaryDraft}
            onChange={(e) => setExperienceSummaryDraft(e.target.value)}
            onBlur={() => {
              if (experienceSummaryDraft !== (profile.experienceSummary || '')) {
                void saveProfile({ experienceSummary: experienceSummaryDraft });
              }
            }}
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

        {onUploadCvFile && (
          <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid rgba(113,113,122,0.2)' }}>
            <h4 className="text-xs font-semibold mb-1.5 flex items-center gap-1.5">
              <FileText size={14} /> Arsip Dokumen CV (PDF / DOCX / TXT / MD)
            </h4>
            <p className="setting-desc mb-3">
              Unggah berkas CV asli Anda (maks 10 MB) untuk dilampirkan ke versi CV di PocketBase dan diekstrak teksnya sebagai referensi pencocokan ATS.
            </p>
            <div className="form-grid-2 mb-2.5">
              <label>
                Kode Versi CV (opsional)
                <input
                  value={cvVersionInput}
                  onChange={(e) => setCvVersionInput(e.target.value)}
                  placeholder="e.g. CV-Backend-v3"
                />
              </label>
              <label>
                Label / Peruntukan (opsional)
                <input
                  value={cvLabelInput}
                  onChange={(e) => setCvLabelInput(e.target.value)}
                  placeholder="e.g. Senior Go / Platform"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={cvFileInputRef}
                type="file"
                accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
                className="hidden"
                onChange={(e) => void handleCvFileUpload(e)}
              />
              <button
                type="button"
                className="secondary compact-btn inline-flex items-center gap-1.5"
                disabled={isUploadingCv}
                onClick={() => cvFileInputRef.current?.click()}
              >
                <Upload size={13} />
                <span>{isUploadingCv ? 'Mengunggah & Mengekstrak...' : 'Unggah File CV'}</span>
              </button>
              <span className="micro-note">Format: PDF, DOCX, TXT, MD (Maks 10 MB)</span>
            </div>

            {cvUploadMsg && (
              <div className={`feedback-banner ${cvUploadMsg.type} mt-2.5`}>{cvUploadMsg.text}</div>
            )}

            {cvs.length > 0 && (
              <div className="mt-3 space-y-2">
                {cvs.map((cv) => {
                  const fileUrl = getCvFileUrl ? getCvFileUrl(cv) : '';
                  return (
                    <div
                      key={cv.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5 flex-wrap">
                          <span>{cv.label}</span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                            {cv.version}
                          </span>
                          {cv.isMaster && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                              Master
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-500 mt-0.5">
                          {cv.fileName ? `Berkas: ${cv.fileName}` : 'Format ATS terstruktur'}{' '}
                          {cv.atsScore ? `· Skor ATS ${cv.atsScore}/100` : ''} · {cv.applications || 0} lamaran
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {fileUrl && (
                          <a
                            href={fileUrl}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="secondary compact-btn inline-flex items-center gap-1 text-[11px]"
                          >
                            <ExternalLink size={12} /> Unduh
                          </a>
                        )}
                        {onSaveCvArtifact && !cv.isMaster && (
                          <button
                            type="button"
                            className="secondary compact-btn inline-flex items-center gap-1 text-[11px]"
                            onClick={() => void onSaveCvArtifact({ id: cv.id, isMaster: true })}
                            title="Jadikan Master CV"
                          >
                            <Star size={12} /> Set Master
                          </button>
                        )}
                        {onDeleteCvArtifact &&
                          (confirmDeleteCvId === cv.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                className="primary compact-btn text-[11px]"
                                onClick={() => {
                                  setConfirmDeleteCvId(null);
                                  void onDeleteCvArtifact(cv.id);
                                }}
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                className="secondary compact-btn text-[11px]"
                                onClick={() => setConfirmDeleteCvId(null)}
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="secondary compact-btn inline-flex items-center gap-1 text-[11px]"
                              onClick={() => setConfirmDeleteCvId(cv.id)}
                              title="Hapus CV ini"
                            >
                              <Trash2 size={12} />
                            </button>
                          ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="settings-card">
        <h3>Keamanan &amp; Ubah Password</h3>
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
                placeholder="Minimal 10 karakter"
              />
            </label>
          </div>

          <label>
            Konfirmasi Password Baru
            <input
              type="password"
              autoComplete="new-password"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              placeholder="Ulangi password baru"
            />
          </label>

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

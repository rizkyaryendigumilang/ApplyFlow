import { useState } from 'react';
import {
  Users,
  UserPlus,
  Shield,
  Key,
  Check,
  X,
  Mail,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { pb } from '../../lib/pocketbase';
import { useTeamMembers } from '../../hooks/useTeamMembers';
import type { TeamMemberRole, TeamMemberStatus } from '../../lib/pb-types';

interface TeamMemberDisplay {
  id: string;
  name: string;
  email: string;
  role: TeamMemberRole;
  status: TeamMemberStatus;
  joinedAt: string;
  isOwner?: boolean;
}

export function UserManagementView() {
  const { members: persistedMembers, loading, inviteMember, updateMemberStatus, removeMember } =
    useTeamMembers();

  const ownerRow: TeamMemberDisplay = {
    id: 'usr-owner',
    name:
      (pb.authStore.model?.displayName as string) ||
      (pb.authStore.model?.name as string) ||
      'Pemilik Akun',
    email: (pb.authStore.model?.email as string) || 'Mode Lokal (Offline)',
    role: 'Admin',
    status: 'Active',
    joinedAt:
      (pb.authStore.model?.created as string | undefined)?.slice(0, 10) ||
      new Date().toISOString().slice(0, 10),
    isOwner: true,
  };

  const members: TeamMemberDisplay[] = [
    ownerRow,
    ...persistedMembers.map((m) => ({
      id: m.id,
      name: m.name,
      email: m.email,
      role: m.role,
      status: m.status,
      joinedAt: (m.joinedAt || m.created || '').slice(0, 10) || '-',
      isOwner: false,
    })),
  ];

  const [activeTab, setActiveTab] = useState<'members' | 'roles' | 'security'>('members');
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<TeamMemberRole>('Career Coach');
  const [isSubmittingInvite, setIsSubmittingInvite] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteName.trim() || !inviteEmail.trim()) return;
    setIsSubmittingInvite(true);
    try {
      const res = await inviteMember({
        name: inviteName,
        email: inviteEmail,
        role: inviteRole,
      });
      setIsInviteOpen(false);
      setInviteName('');
      setInviteEmail('');
      setNotice(res.message);
      setTimeout(() => setNotice(null), 6000);
    } catch (err) {
      setNotice(
        `Gagal mengirim undangan: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setIsSubmittingInvite(false);
    }
  };

  const handleResendInvite = async (member: TeamMemberDisplay) => {
    try {
      const res = await inviteMember({
        name: member.name,
        email: member.email,
        role: member.role,
      });
      setNotice(res.message);
      setTimeout(() => setNotice(null), 6000);
    } catch (err) {
      setNotice(
        `Gagal mengirim ulang undangan: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  };

  const handleRemoveMember = async (id: string) => {
    setConfirmDeleteId(null);
    await removeMember(id);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-6 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#18181b] shadow-2xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 flex items-center justify-center">
              <Users size={17} />
            </div>
            <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
              Manajemen Pengguna & Kolaborator
            </h1>
            <span className="text-[10px] font-mono uppercase font-semibold px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
              Direktori Kolaborator
            </span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
            Catat kolaborator (mentor karir, reviewer, atau headhunter) dan kirim undangan email untuk berbagi ringkasan progres. Isolasi database PocketBase tetap menegakkan aturan ketat <code className="font-mono text-[11px]">owner = @request.auth.id</code> per akun pemilik.
          </p>
        </div>

        <button
          onClick={() => setIsInviteOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 active:scale-[0.98] transition-all cursor-pointer shadow-2xs"
        >
          <UserPlus size={14} /> Undang Anggota Baru
        </button>
      </div>

      {notice && (
        <div className="flex items-center justify-between px-4 py-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="text-emerald-800 dark:text-emerald-300 hover:opacity-75 font-bold cursor-pointer">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-6 border-b border-zinc-200/80 dark:border-zinc-800 text-xs font-medium">
        <button
          onClick={() => setActiveTab('members')}
          className={`pb-3 flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'members'
              ? 'border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100 font-semibold'
              : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
          }`}
        >
          <Users size={14} /> Anggota Tim ({members.length})
        </button>
        <button
          onClick={() => setActiveTab('roles')}
          className={`pb-3 flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'roles'
              ? 'border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100 font-semibold'
              : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
          }`}
        >
          <Shield size={14} /> Matriks Peran & Izin
        </button>
        <button
          onClick={() => setActiveTab('security')}
          className={`pb-3 flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'security'
              ? 'border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100 font-semibold'
              : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
          }`}
        >
          <Key size={14} /> Keamanan & Sesi Aktif
        </button>
      </div>

      {/* Tab: Members */}
      {activeTab === 'members' && (
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#18181b] overflow-hidden shadow-2xs">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-zinc-50/70 dark:bg-zinc-900/50 border-b border-zinc-200/80 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-400">
                <th className="py-2.5 px-4 font-semibold">Pengguna</th>
                <th className="py-2.5 px-4 font-semibold">Peran (Role)</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
                <th className="py-2.5 px-4 font-semibold">Bergabung</th>
                <th className="py-2.5 px-4 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {members.map((member) => (
                <tr key={member.id} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-900/30 transition-colors">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2.5">
                      <span className="w-7 h-7 rounded-full bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                        {member.name.slice(0, 2).toUpperCase()}
                      </span>
                      <div>
                        <strong className="text-zinc-900 dark:text-zinc-100 font-semibold block">{member.name}</strong>
                        <span className="text-zinc-500 text-[11px] block">{member.email}</span>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span className="inline-block px-2 py-0.5 rounded text-[10px] font-mono font-medium border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-850 text-zinc-700 dark:text-zinc-300">
                      {member.role}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-mono font-semibold border ${
                        member.status === 'Active'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                          : 'border-amber-200 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                      }`}
                    >
                      {member.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono text-zinc-500 text-[11px]">
                    {member.joinedAt}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {!member.isOwner && (
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        <button
                          type="button"
                          onClick={() => void handleResendInvite(member)}
                          className="p-1.5 rounded text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                          title="Kirim ulang undangan"
                        >
                          <RefreshCw size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void updateMemberStatus(
                              member.id,
                              member.status === 'Suspended' ? 'Active' : 'Suspended'
                            )
                          }
                          className="px-2 py-1 rounded text-[10px] font-mono border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                        >
                          {member.status === 'Suspended' ? 'Aktifkan' : 'Nonaktifkan'}
                        </button>
                        {confirmDeleteId === member.id ? (
                          <div className="inline-flex items-center gap-1 ml-1">
                            <button
                              type="button"
                              onClick={() => void handleRemoveMember(member.id)}
                              className="px-2 py-1 rounded text-[10px] font-semibold bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer"
                            >
                              Konfirmasi Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded text-[10px] border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(member.id)}
                            className="p-1.5 rounded text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                            title="Hapus anggota"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab: Roles Matrix */}
      {activeTab === 'roles' && (
        <div className="p-6 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#18181b] shadow-2xs">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-1 tracking-tight">
            Matriks Peran Referensi (Kolaborator Eksternal)
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4 leading-relaxed">
            Ruang kerja ApplyFlow menerapkan isolasi pemilik tunggal (<code className="font-mono text-[11px]">owner = @request.auth.id</code>), sehingga anggota undangan tidak mengakses database akun Anda secara langsung melainkan menerima ringkasan/undangan kolaborasi. Tabel di bawah adalah matriks acuan peran kolaborator.
          </p>

          <div className="rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-zinc-50/70 dark:bg-zinc-900/50 border-b border-zinc-200/80 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-400">
                  <th className="py-2 px-3.5 font-semibold">Kewenangan</th>
                  <th className="py-2 px-3.5 font-semibold text-center">Admin</th>
                  <th className="py-2 px-3.5 font-semibold text-center">Kandidat</th>
                  <th className="py-2 px-3.5 font-semibold text-center">Coach Karir</th>
                  <th className="py-2 px-3.5 font-semibold text-center">Rekruter</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70 text-xs">
                {[
                  { perm: 'Kelola Lamaran & Gaji', adm: true, cand: true, coach: false, rec: false },
                  { perm: 'Lihat Ringkasan CV ATS', adm: true, cand: true, coach: true, rec: true },
                  { perm: 'Beri Catatan & Feedback STAR', adm: true, cand: true, coach: true, rec: false },
                  { perm: 'Akses Token OAuth Gmail', adm: true, cand: false, coach: false, rec: false },
                  { perm: 'Tambah Rekomendasi Lead Baru', adm: true, cand: true, coach: false, rec: true },
                  { perm: 'Ekspor Data CSV & Backup', adm: true, cand: true, coach: false, rec: false },
                ].map((row) => (
                  <tr key={row.perm} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-900/30">
                    <td className="py-2.5 px-3.5 font-medium text-zinc-800 dark:text-zinc-200">{row.perm}</td>
                    <td className="py-2.5 px-3.5 text-center">{row.adm ? <Check size={14} className="text-emerald-600 mx-auto" /> : <span className="text-zinc-300">-</span>}</td>
                    <td className="py-2.5 px-3.5 text-center">{row.cand ? <Check size={14} className="text-emerald-600 mx-auto" /> : <span className="text-zinc-300">-</span>}</td>
                    <td className="py-2.5 px-3.5 text-center">{row.coach ? <Check size={14} className="text-emerald-600 mx-auto" /> : <span className="text-zinc-300">-</span>}</td>
                    <td className="py-2.5 px-3.5 text-center">{row.rec ? <Check size={14} className="text-emerald-600 mx-auto" /> : <span className="text-zinc-300">-</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab: Security */}
      {activeTab === 'security' && (
        <div className="p-6 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#18181b] shadow-2xs">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-1 tracking-tight">
            Status Sesi & Runtime Aktif
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4 leading-relaxed">
            Informasi koneksi autentikasi dan perangkat yang sedang menjalankan sesi ini secara langsung.
          </p>

          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between p-3.5 rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/50 dark:bg-zinc-900/30 text-xs">
              <div>
                <strong className="text-zinc-900 dark:text-zinc-100 font-semibold block">
                  {pb.authStore.isValid ? 'Sesi Terautentikasi PocketBase' : 'Mode Penyimpanan Lokal Browser'}
                </strong>
                <span className="text-zinc-500 text-[11px] block mt-0.5 font-mono">
                  Akun: {(pb.authStore.model?.email as string) || 'Tanpa sesi server'} · Endpoint: {pb.baseUrl}
                </span>
              </div>
              <span
                className={
                  pb.authStore.isValid
                    ? 'px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                    : 'px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                }
              >
                {pb.authStore.isValid ? 'Terhubung' : 'Mode Lokal'}
              </span>
            </div>

            <div className="flex items-center justify-between p-3.5 rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/50 dark:bg-zinc-900/30 text-xs">
              <div>
                <strong className="text-zinc-900 dark:text-zinc-100 font-semibold block">Perangkat Saat Ini</strong>
                <span className="text-zinc-500 text-[11px] block mt-0.5 break-all">
                  {typeof navigator !== 'undefined' ? navigator.userAgent : 'Browser Runtime'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Invite Modal */}
      {isInviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/40 backdrop-blur-xs animate-in fade-in duration-150" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 shadow-2xl text-zinc-900 dark:text-zinc-100 flex flex-col gap-4" aria-busy={loading}>
            <div className="flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 flex items-center justify-center">
                  <Mail size={13} />
                </div>
                <span className="text-[10px] font-mono uppercase tracking-wider font-semibold text-zinc-400">
                  UNDANG REKAN KOLABORASI
                </span>
              </div>
              <button onClick={() => setIsInviteOpen(false)} aria-label="Tutup modal" className="p-1 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200">
                <X size={16} />
              </button>
            </div>

            <div>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Undang Rekan Tim atau Mentor
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                Kirimkan tautan undangan dengan tingkat kewenangan peran yang ditentukan.
              </p>
            </div>

            <form onSubmit={handleSendInvite} className="flex flex-col gap-3 text-xs">
              <div>
                <label className="block text-[10px] font-mono uppercase font-semibold text-zinc-400 mb-1">
                  Nama Lengkap *
                </label>
                <input
                  type="text"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Contoh: Mentor Budi"
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100"
                  required
                />
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase font-semibold text-zinc-400 mb-1">
                  Alamat Email *
                </label>
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="nama@perusahaan.com"
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100"
                  required
                />
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase font-semibold text-zinc-400 mb-1">
                  Peran yang Ditugaskan
                </label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as TeamMemberRole)}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100"
                >
                  <option value="Career Coach">Career Coach (Dapat meninjau CV dan memberi feedback)</option>
                  <option value="Candidate">Candidate (Dapat mengelola daftar lamaran)</option>
                  <option value="Recruiter">Recruiter (Dapat mengirim rekomendasi lead)</option>
                  <option value="Admin">Admin (Akses penuh sistem)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800 mt-2">
                <button
                  type="button"
                  onClick={() => setIsInviteOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingInvite}
                  className="px-4 py-1.5 text-xs font-medium rounded-lg bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingInvite ? 'Menyimpan...' : 'Kirim Undangan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

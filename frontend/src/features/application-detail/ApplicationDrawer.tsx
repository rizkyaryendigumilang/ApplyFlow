import React, { useEffect, useState } from 'react';
import {
  X,
  ShieldAlert,
  Send,
  Printer,
  Award,
  ExternalLink,
  Briefcase,
  MapPin,
  Clock,
  User,
  Mail,
  FileText,
  AlertCircle,
  Link2,
  Trash2,
  Pencil,
  Save,
  Check,
} from 'lucide-react';
import type { Application, Interview, Status } from '../../lib/pb-types';
import type { ContractChecklist } from '../../lib/vendor-risk-evaluator';
import { parsePaySummary, salary, sanitizeUrl } from '../../lib/utils';
import { useApplicationEvents } from '../../hooks/useApplicationEvents';
import { VendorRiskModal } from './VendorRiskModal';
import { AtsResumeFormatterModal } from '../resume-formatter/AtsResumeFormatterModal';
import { StarCoachModal } from '../interview-prep/StarCoachModal';
import { ContractInspectorModal } from '../offer-calculator/ContractInspectorModal';

import {
  STATUS_RANKS,
  validateStatusTransition,
} from '../../hooks/application-helpers';
export { STATUS_RANKS };

const allStatuses: Status[] = [
  'Wishlist',
  'Applied',
  'Viewed',
  'Screening',
  'Interview',
  'Offer',
  'Rejected',
  'Ghosted',
];

export interface ApplicationDrawerProps {
  application: Application;
  onClose: () => void;
  onUpdateStatus: (id: string, s: Status) => Promise<void>;
  onUpdate?: (id: string, patch: Partial<Application>) => Promise<Application | unknown>;
  onOpenFollowUp: (a: Application) => void;
  onDelete?: (id: string) => Promise<void>;
  interviews?: Interview[];
  onAddInterview?: (data: Omit<Interview, 'id'>) => Promise<Interview>;
  onUpdateInterview?: (id: string, patch: Partial<Interview>) => Promise<Interview>;
}

export const ApplicationDrawer: React.FC<ApplicationDrawerProps> = ({
  application: a,
  onClose,
  onUpdateStatus,
  onUpdate,
  onOpenFollowUp,
  onDelete,
  interviews = [],
  onAddInterview,
  onUpdateInterview,
}) => {
  const [activeTab, setActiveTab] = useState<'properties' | 'activity' | 'notes'>('properties');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showVendorRisk, setShowVendorRisk] = useState(false);
  const [showAtsResume, setShowAtsResume] = useState(false);
  const [showStarCoach, setShowStarCoach] = useState(false);
  const [showContractInspector, setShowContractInspector] = useState(false);
  const { events, loading: eventsLoading } = useApplicationEvents(a.id);

  const [draftNotes, setDraftNotes] = useState(a.notes || '');
  const [savingNotes, setSavingNotes] = useState(false);
  const [notesSavedMsg, setNotesSavedMsg] = useState(false);
  const [isEditingProps, setIsEditingProps] = useState(false);
  const [savingProps, setSavingProps] = useState(false);
  const [editForm, setEditForm] = useState({
    company: a.company,
    position: a.position,
    location: a.location || '',
    type: a.type,
    mode: a.mode,
    pay: a.pay || '',
    link: a.link || '',
    contactName: a.contactName || '',
    contact: a.contact || '',
    cvVersion: a.cvVersion || '',
    sentAt: (a.sentAt || '').slice(0, 10),
    nextFollowUp: (a.nextFollowUp || '').slice(0, 10),
  });

  useEffect(() => {
    setDraftNotes(a.notes || '');
    setNotesSavedMsg(false);
    setIsEditingProps(false);
    setEditForm({
      company: a.company,
      position: a.position,
      location: a.location || '',
      type: a.type,
      mode: a.mode,
      pay: a.pay || '',
      link: a.link || '',
      contactName: a.contactName || '',
      contact: a.contact || '',
      cvVersion: a.cvVersion || '',
      sentAt: (a.sentAt || '').slice(0, 10),
      nextFollowUp: (a.nextFollowUp || '').slice(0, 10),
    });
  }, [a]);

  const linkedInterview = interviews.find((i) => i.application === a.id) || null;
  let initialVendorChecklist: Partial<ContractChecklist> | undefined;
  if (a.contractInspection?.notes && a.contractInspection.notes.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(a.contractInspection.notes) as Partial<ContractChecklist>;
      if (parsed && typeof parsed === 'object') initialVendorChecklist = parsed;
    } catch {
      // Notes hold plain contract text from ContractInspectorModal
    }
  }

  const handleSaveNotes = async () => {
    if (!onUpdate || savingNotes) return;
    setError('');
    setSavingNotes(true);
    setNotesSavedMsg(false);
    try {
      await onUpdate(a.id, { notes: draftNotes });
      setNotesSavedMsg(true);
      setTimeout(() => setNotesSavedMsg(false), 2500);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan catatan');
    } finally {
      setSavingNotes(false);
    }
  };

  const handleSaveProperties = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdate || savingProps) return;
    if (!editForm.company.trim() || !editForm.position.trim()) {
      setError('Nama perusahaan dan posisi wajib diisi.');
      return;
    }
    setError('');
    setSavingProps(true);
    try {
      const cleanedLink = sanitizeUrl(editForm.link);
      const parsedPay = editForm.pay.trim() ? parsePaySummary(editForm.pay) : null;
      await onUpdate(a.id, {
        company: editForm.company.trim(),
        position: editForm.position.trim(),
        location: editForm.location.trim(),
        type: editForm.type,
        mode: editForm.mode,
        pay: editForm.pay.trim(),
        ...(parsedPay
          ? {
              salaryMin: parsedPay.salaryMin,
              salaryMax: parsedPay.salaryMax,
              salaryPeriod: parsedPay.salaryPeriod,
            }
          : {}),
        link: cleanedLink === '#' ? '' : cleanedLink,
        contactName: editForm.contactName.trim(),
        contact: editForm.contact.trim(),
        cvVersion: editForm.cvVersion.trim(),
        sentAt: editForm.sentAt || a.sentAt,
        nextFollowUp: editForm.nextFollowUp || '',
      });
      setIsEditingProps(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan perubahan properti');
    } finally {
      setSavingProps(false);
    }
  };

  const safeLink = sanitizeUrl(a.link);
  const hasSafeLink = Boolean(safeLink && safeLink !== '#');

  const handleStatusChange = async (newStatus: Status) => {
    setError('');

    const violation = validateStatusTransition(a.status, newStatus);
    if (violation) {
      setError(violation);
      return;
    }

    try {
      await onUpdateStatus(a.id, newStatus);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan status');
    }
  };

  const handleConfirmDelete = async () => {
    if (!onDelete || deleting) return;
    setError('');
    setDeleting(true);
    try {
      await onDelete(a.id);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menghapus lamaran');
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs animate-in fade-in duration-150 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Detail Peluang Karier"
    >
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 w-full max-w-xl h-full bg-white dark:bg-[#121214] border-l border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
        {/* 1. Header Toolbar (Twenty CRM style) */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-zinc-200/80 dark:border-zinc-800/80 text-xs">
          <div className="flex items-center gap-2 text-zinc-500">
            <Briefcase size={14} className="text-zinc-400" />
            <span className="font-semibold text-zinc-700 dark:text-zinc-300">Peluang Karier</span>
          </div>

          <div className="flex items-center gap-1.5">
            {hasSafeLink && (
              <a
                href={safeLink}
                target="_blank"
                rel="noreferrer noopener"
                className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                title="Buka Link Lowongan Asli"
              >
                <ExternalLink size={14} />
              </a>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              aria-label="Tutup Panel"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* 2. Record Header Card */}
        <div className="px-6 py-5 border-b border-zinc-100 dark:border-zinc-800/60 bg-zinc-50/50 dark:bg-zinc-900/20">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 flex items-center justify-center font-bold text-sm shadow-sm flex-shrink-0">
              {a.company[0]?.toUpperCase() || 'C'}
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100 tracking-tight truncate">
                {a.position}
              </h2>
              <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">{a.company}</span>
                <span>·</span>
                <span className="flex items-center gap-1">
                  <MapPin size={11} /> {a.location}
                </span>
              </div>
            </div>
          </div>

          {/* Status selector pill in Twenty CRM style */}
          <div className="mt-4 flex items-center justify-between gap-3 pt-3 border-t border-zinc-200/60 dark:border-zinc-800/60">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Tahap Seleksi:</span>
            <div className="relative">
              <select
                id="status-select"
                value={a.status}
                onChange={(e) => handleStatusChange(e.target.value as Status)}
                className="px-3 py-1 text-xs font-semibold rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-2xs focus:outline-none focus:ring-1 focus:ring-zinc-400 cursor-pointer"
              >
                {allStatuses.map((s) => {
                  const violation = validateStatusTransition(a.status, s);
                  const isOfferToRejected = a.status === 'Offer' && s === 'Rejected';
                  const isDowngrade = Boolean(violation) && !isOfferToRejected;
                  const isDisabled = Boolean(violation);

                  return (
                    <option key={s} value={s} disabled={isDisabled}>
                      {s}
                      {isDowngrade ? ' (Regresi diblokir)' : ''}
                      {isOfferToRejected ? ' (Offer terkunci)' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {error && (
            <div className="mt-2.5 p-2 rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle size={14} className="flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* 3. Action Buttons Row (Twenty CRM style) */}
        <div className="px-6 py-2.5 bg-white dark:bg-[#121214] border-b border-zinc-200/70 dark:border-zinc-800/70 flex items-center gap-2 overflow-x-auto scrollbar-none">
          <button
            onClick={() => onOpenFollowUp(a)}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 transition-colors flex-shrink-0"
          >
            <Send size={12} className="text-emerald-600" />
            <span>Follow-Up</span>
          </button>

          <button
            onClick={() => setShowStarCoach(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 transition-colors flex-shrink-0"
          >
            <Award size={12} className="text-amber-500" />
            <span>STAR Coach</span>
          </button>

          <button
            onClick={() => setShowVendorRisk(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 transition-colors flex-shrink-0"
          >
            <ShieldAlert size={12} className="text-amber-500" />
            <span>Audit Vendor ({a.type})</span>
          </button>

          <button
            onClick={() => setShowAtsResume(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 transition-colors flex-shrink-0"
          >
            <Printer size={12} className="text-zinc-600 dark:text-zinc-300" />
            <span>Format ATS</span>
          </button>

          {a.status === 'Offer' && (
            <button
              onClick={() => setShowContractInspector(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 transition-colors flex-shrink-0"
            >
              <ShieldAlert size={12} />
              <span>Inspeksi Offering</span>
            </button>
          )}
        </div>

        {/* 4. Tab Navigation (Twenty CRM style) */}
        <div className="flex border-b border-zinc-200/80 dark:border-zinc-800/80 px-6 gap-6 text-xs font-medium">
          <button
            onClick={() => setActiveTab('properties')}
            className={`py-2.5 border-b-2 transition-colors ${
              activeTab === 'properties'
                ? 'border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100 font-semibold'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            Properti & Kompensasi
          </button>
          <button
            onClick={() => setActiveTab('activity')}
            className={`py-2.5 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'activity'
                ? 'border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100 font-semibold'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <span>Riwayat Aktivitas</span>
            {events.length > 0 && (
              <span className="text-[10px] font-mono px-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                {events.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('notes')}
            className={`py-2.5 border-b-2 transition-colors ${
              activeTab === 'notes'
                ? 'border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100 font-semibold'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            Catatan
          </button>
        </div>

        {/* 5. Tab Content Area */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {activeTab === 'properties' && (
            <div className="space-y-4">
              {onUpdate && (
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                    Detail &amp; Properti Lamaran
                  </span>
                  {!isEditingProps && (
                    <button
                      type="button"
                      onClick={() => setIsEditingProps(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <Pencil size={11} />
                      <span>Edit Properti</span>
                    </button>
                  )}
                </div>
              )}

              {isEditingProps ? (
                <form onSubmit={handleSaveProperties} className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-[10px] font-semibold uppercase text-zinc-500">Perusahaan *</span>
                      <input
                        type="text"
                        required
                        value={editForm.company}
                        onChange={(e) => setEditForm((f) => ({ ...f, company: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[10px] font-semibold uppercase text-zinc-500">Posisi *</span>
                      <input
                        type="text"
                        required
                        value={editForm.position}
                        onChange={(e) => setEditForm((f) => ({ ...f, position: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[10px] font-semibold uppercase text-zinc-500">Lokasi</span>
                      <input
                        type="text"
                        value={editForm.location}
                        onChange={(e) => setEditForm((f) => ({ ...f, location: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[10px] font-semibold uppercase text-zinc-500">Rentang Gaji (Pay)</span>
                      <input
                        type="text"
                        value={editForm.pay}
                        onChange={(e) => setEditForm((f) => ({ ...f, pay: e.target.value }))}
                        placeholder="e.g. Rp 15.000.000 - Rp 22.000.000"
                        className="w-full px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 font-mono"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[10px] font-semibold uppercase text-zinc-500">Penempatan</span>
                      <select
                        value={editForm.type}
                        onChange={(e) => setEditForm((f) => ({ ...f, type: e.target.value as Application['type'] }))}
                        className="w-full px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                      >
                        <option value="In-house">In-house</option>
                        <option value="Vendor / Outsource">Vendor / Outsource</option>
                        <option value="Contract">Contract</option>
                        <option value="Full-time">Full-time</option>
                        <option value="Part-time">Part-time</option>
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[10px] font-semibold uppercase text-zinc-500">Mode Kerja</span>
                      <select
                        value={editForm.mode}
                        onChange={(e) => setEditForm((f) => ({ ...f, mode: e.target.value as Application['mode'] }))}
                        className="w-full px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                      >
                        <option value="Remote">Remote</option>
                        <option value="Hybrid">Hybrid</option>
                        <option value="On-site">On-site</option>
                        <option value="In-person">In-person</option>
                      </select>
                    </label>
                    <label className="block space-y-1 sm:col-span-2">
                      <span className="text-[10px] font-semibold uppercase text-zinc-500">Tautan Lowongan</span>
                      <input
                        type="url"
                        value={editForm.link}
                        onChange={(e) => setEditForm((f) => ({ ...f, link: e.target.value }))}
                        placeholder="https://..."
                        className="w-full px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 font-mono"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[10px] font-semibold uppercase text-zinc-500">Nama Kontak HR</span>
                      <input
                        type="text"
                        value={editForm.contactName}
                        onChange={(e) => setEditForm((f) => ({ ...f, contactName: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[10px] font-semibold uppercase text-zinc-500">Email / Telepon</span>
                      <input
                        type="text"
                        value={editForm.contact}
                        onChange={(e) => setEditForm((f) => ({ ...f, contact: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[10px] font-semibold uppercase text-zinc-500">Tanggal Kirim</span>
                      <input
                        type="date"
                        value={editForm.sentAt}
                        onChange={(e) => setEditForm((f) => ({ ...f, sentAt: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 font-mono"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[10px] font-semibold uppercase text-zinc-500">Target Follow-Up</span>
                      <input
                        type="date"
                        value={editForm.nextFollowUp}
                        onChange={(e) => setEditForm((f) => ({ ...f, nextFollowUp: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 font-mono"
                      />
                    </label>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsEditingProps(false)}
                      className="px-3 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 font-medium"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={savingProps}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 font-semibold disabled:opacity-50"
                    >
                      <Save size={12} />
                      <span>{savingProps ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/50 dark:bg-zinc-900/30">
                  <span className="text-[10px] uppercase font-semibold text-zinc-400 tracking-wider block mb-1">
                    Estimasi Gaji / THP
                  </span>
                  <span className="font-mono text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    {salary(a)}
                  </span>
                </div>

                <div className="p-3 rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/50 dark:bg-zinc-900/30">
                  <span className="text-[10px] uppercase font-semibold text-zinc-400 tracking-wider block mb-1">
                    Mode & Penempatan
                  </span>
                  <span className="font-medium text-zinc-800 dark:text-zinc-200">
                    {a.type} · {a.mode}
                  </span>
                </div>
              </div>

              {/* Properties table in Twenty CRM style */}
              <div className="border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg overflow-hidden text-xs">
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
                  {a.link && (
                    <div className="flex items-center justify-between p-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-900/40">
                      <span className="text-zinc-500 flex items-center gap-2">
                        <Link2 size={13} className="text-zinc-400" /> Tautan Lowongan (Link)
                      </span>
                      {hasSafeLink ? (
                        <a
                          href={safeLink}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="font-mono text-zinc-800 dark:text-zinc-200 underline decoration-zinc-300 dark:decoration-zinc-700 hover:decoration-zinc-900 flex items-center gap-1 truncate max-w-[220px]"
                          title={safeLink}
                        >
                          <span className="truncate">{a.link.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span>
                          <ExternalLink size={10} className="flex-shrink-0 opacity-70" />
                        </a>
                      ) : (
                        <span className="font-mono text-zinc-400">URL tidak valid</span>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between p-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-900/40">
                    <span className="text-zinc-500 flex items-center gap-2">
                      <Clock size={13} className="text-zinc-400" /> Tanggal Kirim
                    </span>
                    <span className="font-mono text-zinc-800 dark:text-zinc-200">{a.sentAt}</span>
                  </div>

                  {a.sent && (
                    <div className="flex items-center justify-between p-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-900/40">
                      <span className="text-zinc-500 flex items-center gap-2">
                        <Send size={13} className="text-zinc-400" /> Materi Terkirim (Sent)
                      </span>
                      <span className="font-medium text-zinc-800 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded text-[11px] truncate max-w-[220px]" title={a.sent}>
                        {a.sent}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between p-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-900/40">
                    <span className="text-zinc-500 flex items-center gap-2">
                      <Briefcase size={13} className="text-zinc-400" /> Asal Sumber
                    </span>
                    <span className="font-medium text-zinc-800 dark:text-zinc-200">
                      {a.jobSource || 'Direct Entry'}
                      {a.applicationMethod && ` via ${a.applicationMethod}`}
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-900/40">
                    <span className="text-zinc-500 flex items-center gap-2">
                      <User size={13} className="text-zinc-400" /> Kontak HR (Contact)
                    </span>
                    <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate max-w-[200px]">
                      {a.contactName || 'Belum ada kontak'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-900/40">
                    <span className="text-zinc-500 flex items-center gap-2">
                      <Mail size={13} className="text-zinc-400" /> Email / Telepon
                    </span>
                    <span className="text-zinc-700 dark:text-zinc-300 truncate max-w-[200px]">
                      {a.contact || 'Tidak dicantumkan'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-900/40">
                    <span className="text-zinc-500 flex items-center gap-2">
                      <FileText size={13} className="text-zinc-400" /> Varian CV
                    </span>
                    <span className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
                      {a.cvVersion || 'CV-Default'}
                    </span>
                  </div>

                  {a.nextFollowUp && (
                    <div className="flex items-center justify-between p-2.5 bg-amber-50/50 dark:bg-amber-950/20">
                      <span className="text-amber-800 dark:text-amber-300 font-semibold flex items-center gap-2">
                        <Clock size={13} /> Target Follow-Up
                      </span>
                      <span className="font-mono font-bold text-amber-700 dark:text-amber-300">
                        {a.nextFollowUp}
                      </span>
                    </div>
                  )}
                </div>
              </div>
              {a.contractInspection && (
                <div className="p-3 rounded-lg border border-amber-200/80 bg-amber-50/50 dark:border-amber-800/60 dark:bg-amber-950/20 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-amber-800 dark:text-amber-300">
                      Audit Kontrak / Vendor Tersimpan
                    </span>
                    <span className="font-mono text-[11px] font-bold">
                      {a.contractInspection.verdict || `Risk ${a.contractInspection.riskScore}/100`}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                    {a.contractInspection.findings.length} temuan ·{' '}
                    {new Date(a.contractInspection.scannedAt).toLocaleDateString('id-ID')}
                  </p>
                </div>
              )}
                </>
              )}
            </div>
          )}

          {activeTab === 'activity' && (
            <div className="space-y-3">
              {eventsLoading ? (
                <p className="text-xs text-zinc-400">Memuat riwayat aktivitas…</p>
              ) : events.length > 0 ? (
                <div className="space-y-3 border-l-2 border-zinc-200 dark:border-zinc-800 ml-2 pl-4">
                  {events.map((ev) => (
                    <div key={ev.id} className="relative group">
                      <div className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-zinc-400 dark:bg-zinc-600 group-hover:bg-zinc-800 transition-colors" />
                      <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                        {ev.eventType.replace('_', ' ').toUpperCase()}
                      </div>
                      <div className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5">
                        {ev.rawSubject || ev.evidenceSnippet?.slice(0, 100)}
                      </div>
                      <div className="text-[10px] text-zinc-400 font-mono mt-1">
                        {new Date(ev.created || Date.now()).toLocaleString('id-ID')} via{' '}
                        {ev.sourcePlatform || 'system'}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-xs text-zinc-400">
                  Belum ada riwayat email atau notifikasi otomatis yang tercatat.
                </div>
              )}
            </div>
          )}

          {activeTab === 'notes' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block">
                  Catatan Wawancara &amp; Peluang
                </label>
                {notesSavedMsg && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    <Check size={12} /> Tersimpan
                  </span>
                )}
              </div>
              {onUpdate ? (
                <>
                  <textarea
                    rows={7}
                    value={draftNotes}
                    onChange={(e) => setDraftNotes(e.target.value)}
                    placeholder="Tulis catatan hasil wawancara, rincian benefit, atau feedback HR..."
                    className="w-full p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100 select-text"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={savingNotes || draftNotes === (a.notes || '')}
                      onClick={handleSaveNotes}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 text-xs font-semibold disabled:opacity-50"
                    >
                      <Save size={12} />
                      <span>{savingNotes ? 'Menyimpan...' : 'Simpan Catatan'}</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed min-h-[140px] whitespace-pre-wrap">
                  {a.notes || 'Belum ada catatan untuk lowongan ini.'}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 6. Footer Button */}
        <div className="p-4 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/20 space-y-2.5">
          {onDelete && confirmDelete ? (
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/80 text-xs">
              <span className="font-medium text-rose-800 dark:text-rose-200">
                Hapus lamaran ini secara permanen?
              </span>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDelete(false)}
                  className="px-2.5 py-1 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 font-medium hover:bg-zinc-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-semibold disabled:opacity-50"
                >
                  {deleting ? 'Menghapus...' : 'Ya, Hapus'}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              {onDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/20 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/40 text-xs font-semibold transition-colors"
                  title="Hapus lamaran ini"
                >
                  <Trash2 size={13} />
                  <span>Hapus</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-100 dark:text-zinc-950 text-xs font-semibold rounded-md shadow-2xs transition-all active:scale-[0.98]"
              >
                Selesai
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Sub-modals */}
      {showVendorRisk && (
        <VendorRiskModal
          companyName={a.company}
          positionTitle={a.position}
          initialChecklist={initialVendorChecklist}
          onSaveRisk={
            onUpdate
              ? async (inspectionData) => {
                  await onUpdate(a.id, { contractInspection: inspectionData });
                }
              : undefined
          }
          onClose={() => setShowVendorRisk(false)}
        />
      )}

      {showAtsResume && (
        <AtsResumeFormatterModal
          isOpen={showAtsResume}
          onClose={() => setShowAtsResume(false)}
          targetApplication={a}
        />
      )}

      {showStarCoach && (
        <StarCoachModal
          isOpen={showStarCoach}
          onClose={() => setShowStarCoach(false)}
          interview={linkedInterview}
          roleTitle={a.position}
          companyName={a.company}
          onSaveStories={
            linkedInterview && onUpdateInterview
              ? async (stories) => {
                  await onUpdateInterview(linkedInterview.id, {
                    starStories: stories,
                    questions: stories.map((s) => s.question).filter(Boolean),
                  });
                }
              : onAddInterview
              ? async (stories) => {
                  await onAddInterview({
                    application: a.id,
                    round: 'STAR Prep',
                    scheduledAt: '',
                    status: 'Scheduled',
                    questions: stories.map((s) => s.question).filter(Boolean),
                    starStories: stories,
                  });
                }
              : undefined
          }
        />
      )}

      {showContractInspector && (
        <ContractInspectorModal
          isOpen={showContractInspector}
          onClose={() => setShowContractInspector(false)}
          application={a}
          onSaveInspection={
            onUpdate
              ? async (inspectionData) => {
                  await onUpdate(a.id, { contractInspection: inspectionData });
                }
              : undefined
          }
        />
      )}
    </div>
  );
};

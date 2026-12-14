import { useState, type DragEvent } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Eye,
  EyeOff,
  FileText,
  Plus,
  Printer,
  Radar,
  Search,
  Send,
  Settings,
  Sparkles,
  Target,
  X,
  Zap,
} from 'lucide-react';
import type { Application, CVArtifact, Status } from '../../lib/pb-types';
import type { Module } from '../../lib/navigation';
import type { AppFollowUpItem, AppMetricTuple } from '../../hooks/useAppStats';
import { validateStatusTransition } from '../../hooks/application-helpers';
import { responseRate } from '../../lib/utils';
import { ApplicationCard } from '../kanban/ApplicationCard';
import { JobTable } from '../spreadsheet-view/JobTable';
import { EmptyState } from '../../components/ui/EmptyState';

const statuses: Status[] = [
  'Wishlist',
  'Applied',
  'Viewed',
  'Screening',
  'Interview',
  'Offer',
  'Rejected',
  'Ghosted',
];

interface PipelineWorkspaceViewProps {
  applications: Application[];
  filtered: Application[];
  cvs: CVArtifact[];
  metrics: AppMetricTuple[];
  followups: AppFollowUpItem[];
  loading: boolean;
  hasDataError: boolean;
  view: 'board' | 'table';
  query: string;
  onResetQuery: () => void;
  onSelectApplication: (app: Application) => void;
  onOpenAddModal: () => void;
  onOpenFollowUp: (app: Application) => void;
  onOpenAtsResume: () => void;
  onNavigate: (mod: Module) => void;
  onUpdateStatus?: (id: string, status: Status) => Promise<void>;
  onImportApplications: (imported: Partial<Application>[]) => Promise<void>;
}

export function PipelineWorkspaceView({
  applications,
  filtered,
  cvs,
  metrics,
  followups,
  loading,
  hasDataError,
  view,
  query,
  onResetQuery,
  onSelectApplication,
  onOpenAddModal,
  onOpenFollowUp,
  onOpenAtsResume,
  onNavigate,
  onUpdateStatus,
  onImportApplications,
}: PipelineWorkspaceViewProps) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<Status | null>(null);
  const [moveError, setMoveError] = useState('');
  const [showTerminalColumns, setShowTerminalColumns] = useState(false);

  const terminalCount = filtered.filter(
    (a) => a.status === 'Rejected' || a.status === 'Ghosted'
  ).length;
  const visibleStatuses = showTerminalColumns ? statuses : statuses.slice(0, 6);

  const moveCardToStatus = async (appId: string, nextStatus: Status) => {
    if (!appId || !onUpdateStatus) return;
    const app = applications.find((item) => item.id === appId);
    if (!app || app.status === nextStatus) return;

    const violation = validateStatusTransition(app.status, nextStatus);
    if (violation) {
      setMoveError(violation);
      return;
    }

    setMoveError('');
    try {
      await onUpdateStatus(app.id, nextStatus);
    } catch (cause) {
      setMoveError(cause instanceof Error ? cause.message : 'Gagal memperbarui status lamaran.');
    }
  };

  const handleDropOnColumn = async (e: DragEvent<HTMLDivElement>, nextStatus: Status) => {
    e.preventDefault();
    const appId = e.dataTransfer.getData('text/plain') || draggedId;
    setDraggedId(null);
    setDragOverStatus(null);
    if (!appId) return;
    await moveCardToStatus(appId, nextStatus);
  };

  return (
    <div className="space-y-6">
      {hasDataError && (
        <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between">
          <span>Gagal memuat beberapa data dari PocketBase.</span>
          <button onClick={() => location.reload()} className="font-semibold underline">
            Muat Ulang
          </button>
        </div>
      )}

      {/* 1. Twenty CRM KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {metrics.map(([label, value, detail], i) => (
          <div
            key={label}
            className="bg-white dark:bg-[#18181b] border border-zinc-200/90 dark:border-zinc-800/90 rounded-lg p-3.5 shadow-2xs hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
          >
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 mb-1.5">
              <span className="font-medium">{label}</span>
              {i === 0 ? (
                <Target size={14} className="text-zinc-400" />
              ) : i === 1 ? (
                <Activity size={14} className="text-zinc-400" />
              ) : i === 2 ? (
                <Eye size={14} className="text-zinc-400" />
              ) : (
                <Sparkles size={14} className="text-zinc-400" />
              )}
            </div>
            <div className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 font-mono">
              {value}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1 truncate">{detail}</div>
          </div>
        ))}
      </div>

      {/* 2. Main Workspace (Kanban Board or Table View) in Twenty CRM style */}
      <div className="bg-white dark:bg-[#18181b] border border-zinc-200/90 dark:border-zinc-800/90 rounded-xl p-4 shadow-2xs">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-zinc-100 dark:border-zinc-800/80">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
              Pipa Peluang Karier
            </h2>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 font-medium border border-zinc-200/60 dark:border-zinc-700/60">
              {filtered.length} posisi
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {view === 'board' && (
              <button
                type="button"
                onClick={() => setShowTerminalColumns((prev) => !prev)}
                className="flex items-center gap-1.5 px-2.5 py-1 bg-white hover:bg-zinc-50 border border-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 rounded-md text-xs font-medium shadow-2xs transition-all"
                title="Tampilkan atau sembunyikan kolom Rejected dan Ghosted"
              >
                {showTerminalColumns ? <EyeOff size={13} /> : <Eye size={13} />}
                <span>
                  {showTerminalColumns ? 'Tutup Arsip' : 'Rejected & Ghosted'}
                </span>
                {terminalCount > 0 && (
                  <span className="text-[10px] font-mono px-1.5 rounded-full bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300">
                    {terminalCount}
                  </span>
                )}
              </button>
            )}
            <button
              onClick={() => onNavigate('jobscout')}
              className="flex items-center gap-1.5 px-3 py-1 bg-white hover:bg-zinc-50 border border-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 rounded-md text-xs font-semibold shadow-2xs transition-all active:scale-[0.98]"
              title="Buka Auto Job Scout untuk memindai lowongan di Jobstreet, LinkedIn, dan Glints"
            >
              <Radar size={13} className="text-zinc-500 dark:text-zinc-400" />
              <span>Radar Lowongan</span>
            </button>
            <button
              onClick={onOpenAddModal}
              className="flex items-center gap-1.5 px-3 py-1 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-100 dark:text-zinc-950 rounded-md text-xs font-semibold shadow-2xs transition-all active:scale-[0.98]"
            >
              <Plus size={13} />
              <span>Tambah Posisi</span>
            </button>
          </div>
        </div>

        {/* Pipeline Funnel Flow Guide */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 mb-4 rounded-xl border border-zinc-200/80 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-900/40 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 text-[10px] font-bold flex items-center justify-center shrink-0">
              ?
            </span>
            <span className="text-zinc-700 dark:text-zinc-300 font-medium">
              Alur Pelacakan: Tarik & lepas (drag-and-drop) kartu ke kanan saat ada progres seleksi: Wishlist &rarr; Applied &rarr; Viewed &rarr; Screening &rarr; Interview &rarr; Offer.
            </span>
          </div>
          <button
            onClick={() => onNavigate('jobscout')}
            className="inline-flex items-center gap-1 font-semibold text-zinc-800 dark:text-zinc-200 hover:underline shrink-0 text-xs"
          >
            <span>Cari Lowongan di Radar</span>
            <ArrowUpRight size={12} />
          </button>
        </div>

        {moveError && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-start justify-between gap-2"
          >
            <div className="flex items-start gap-2">
              <AlertCircle size={14} className="mt-0.5 shrink-0" />
              <span>{moveError}</span>
            </div>
            <button
              type="button"
              onClick={() => setMoveError('')}
              className="text-rose-500 hover:text-rose-700 dark:hover:text-rose-200 p-0.5"
              aria-label="Tutup peringatan"
            >
              <X size={13} />
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex gap-3.5 overflow-x-auto pb-4 scrollbar-thin">
            {statuses.slice(0, 5).map((status) => (
              <div
                key={status}
                className="w-[280px] min-w-[280px] flex-shrink-0 bg-zinc-50/70 dark:bg-zinc-900/30 rounded-xl border border-zinc-200/60 dark:border-zinc-800/60 p-3"
              >
                <div className="flex items-center gap-2 mb-3">
                  <span className={`dot ${status.toLowerCase()}`} />
                  <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    {status}
                  </span>
                </div>
                <div className="space-y-2">
                  <div className="h-24 bg-white dark:bg-zinc-800 rounded-lg animate-pulse" />
                  <div className="h-24 bg-white dark:bg-zinc-800 rounded-lg animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 && query ? (
          <EmptyState
            icon={Search}
            title={`Tidak Ditemukan Hasil untuk "${query}"`}
            description="Tidak ada peluang karier yang cocok dengan kata kunci pencarian. Coba ubah ejaan atau bersihkan filter."
            actionLabel="Reset Filter Pencarian"
            onAction={onResetQuery}
          />
        ) : applications.length === 0 ? (
          <EmptyState
            icon={Target}
            title="Papan Pipeline Lamaran Masih Kosong"
            description="Mulai langkah pencarian karir terstruktur Anda. Cari lowongan otomatis di Radar atau catat peluang pertama secara manual."
            actionLabel="+ Tambah Peluang Pertama (N)"
            onAction={onOpenAddModal}
            secondaryActionLabel="Buka Auto Job Scout"
            onSecondaryAction={() => onNavigate('jobscout')}
          />
        ) : view === 'board' ? (
          <div className="flex gap-3.5 overflow-x-auto pb-4 scrollbar-thin">
            {visibleStatuses.map((status) => {
              const colApps = filtered.filter((a) => a.status === status);
              const isDropTarget = dragOverStatus === status;
              return (
                <div
                  key={status}
                  onDragOver={(e) => {
                    if (!onUpdateStatus) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverStatus !== status) setDragOverStatus(status);
                  }}
                  onDragLeave={(e) => {
                    if (
                      dragOverStatus === status &&
                      !e.currentTarget.contains(e.relatedTarget as Node | null)
                    ) {
                      setDragOverStatus(null);
                    }
                  }}
                  onDrop={(e) => void handleDropOnColumn(e, status)}
                  className={`w-[280px] min-w-[280px] flex-shrink-0 flex flex-col bg-zinc-50/70 dark:bg-zinc-900/30 rounded-xl border p-2.5 min-h-[480px] transition-colors ${
                    isDropTarget
                      ? 'border-zinc-900 dark:border-zinc-200 bg-zinc-100/90 dark:bg-zinc-800/50 ring-2 ring-zinc-900/20 dark:ring-white/20'
                      : 'border-zinc-200/60 dark:border-zinc-800/60'
                  }`}
                >
                  <div className="flex items-center justify-between px-1 pb-2.5 mb-2 border-b border-zinc-200/60 dark:border-zinc-800/60 select-none">
                    <div className="flex items-center gap-2">
                      <span className={`dot ${status.toLowerCase()}`} />
                      <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                        {status}
                      </span>
                      <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-zinc-200/60 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 font-medium border border-zinc-200/50 dark:border-zinc-700/50">
                        {colApps.length}
                      </span>
                    </div>

                    <button
                      onClick={onOpenAddModal}
                      className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 p-1 rounded hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors"
                      title={`Tambah lamaran di tahap ${status}`}
                    >
                      <Plus size={13} />
                    </button>
                  </div>

                  <div className="flex-1 flex flex-col gap-2.5">
                    {colApps.map((a) => (
                      <ApplicationCard
                        key={a.id}
                        application={a}
                        draggable={Boolean(onUpdateStatus)}
                        onDragStart={(e) => {
                          if (!onUpdateStatus) return;
                          setDraggedId(a.id);
                          setMoveError('');
                          e.dataTransfer.setData('text/plain', a.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setDragOverStatus(null);
                        }}
                        onMoveStatus={
                          onUpdateStatus
                            ? (nextStatus) => {
                                void moveCardToStatus(a.id, nextStatus);
                              }
                            : undefined
                        }
                        onClick={() => onSelectApplication(a)}
                      />
                    ))}

                    {colApps.length === 0 && (
                      <div className="h-24 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-lg flex flex-col items-center justify-center p-3 text-center text-[11px] text-zinc-400">
                        <span>{isDropTarget ? `Lepas kartu ke ${status}` : 'Belum ada lamaran'}</span>
                        <button
                          onClick={onOpenAddModal}
                          className="mt-1 text-[10px] font-medium text-zinc-600 dark:text-zinc-300 hover:underline flex items-center gap-1"
                        >
                          <Plus size={10} /> Tambah
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <JobTable
            applications={filtered}
            onSelectApplication={onSelectApplication}
            onResetFilters={onResetQuery}
            onImportApplications={onImportApplications}
          />
        )}
      </div>

      {/* 3. Twenty CRM Bento Insights & Follow-up Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#18181b] border border-zinc-200/90 dark:border-zinc-800/90 rounded-lg p-4 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
              <span className="font-semibold text-[10px] uppercase tracking-wider text-zinc-500">
                Follow-up Radar
              </span>
              <Activity size={13} className="text-emerald-500" />
            </div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
              Agenda & Anti-Ghosting
            </h3>
          </div>

          <div className="space-y-2 mt-2">
            {followups.length ? (
              followups.map((item, index) => {
                const matchingApp = applications.find(
                  (a) =>
                    `${a.company} · ${a.position}` === item.title ||
                    item.title.startsWith(a.company)
                );
                return (
                  <div
                    key={`${item.title}-${index}`}
                    onClick={() => matchingApp && onOpenFollowUp(matchingApp)}
                    className="p-2 rounded-md bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/60 dark:border-zinc-700/60 cursor-pointer hover:border-zinc-300 transition-colors text-xs"
                  >
                    <div className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                      {item.title}
                    </div>
                    <div className="text-[10px] text-zinc-400 truncate">{item.detail}</div>
                  </div>
                );
              })
            ) : (
              <div className="text-xs text-zinc-400 py-3 text-center">
                Tidak ada follow-up mendesak hari ini.
              </div>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-[#18181b] border border-zinc-200/90 dark:border-zinc-800/90 rounded-lg p-4 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
              <span className="font-semibold text-[10px] uppercase tracking-wider text-zinc-500">
                CV Experiment Lab
              </span>
              <FileText size={13} className="text-blue-500" />
            </div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
              Performa Varian CV
            </h3>
          </div>

          <div className="space-y-2 mt-2">
            {cvs.slice(0, 2).map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between p-2 rounded-md bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/60 dark:border-zinc-700/60 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                    {c.label}
                  </div>
                  <div className="text-[10px] text-zinc-400">{c.applications} lamaran terkirim</div>
                </div>
                <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 ml-2">
                  {responseRate(c.responses, c.applications)}%
                </span>
              </div>
            ))}
            <button
              type="button"
              onClick={onOpenAtsResume}
              className="w-full mt-2 py-1.5 text-center text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center gap-1.5 transition-colors"
            >
              <Printer size={12} />
              <span>Cetak Format ATS</span>
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-[#18181b] border border-zinc-200/90 dark:border-zinc-800/90 rounded-lg p-4 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
              <span className="font-semibold text-[10px] uppercase tracking-wider text-zinc-500">
                Integritas Funnel
              </span>
              <Zap size={13} className="text-amber-500" />
            </div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
              Status Terjaga Aman
            </h3>
            <p className="text-[11px] text-zinc-400">
              Hierarki seleksi terlindungi secara otomatis (ADR-0002).
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 mt-3">
            <div className="p-2 rounded-md bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/60 dark:border-zinc-700/60">
              <span className="text-[10px] text-zinc-400 block">Posisi Aktif</span>
              <span className="text-lg font-bold font-mono text-zinc-900 dark:text-zinc-100">
                {applications.filter((a) => !['Rejected', 'Ghosted'].includes(a.status)).length}
              </span>
            </div>
            <div className="p-2 rounded-md bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/60 dark:border-zinc-700/60">
              <span className="text-[10px] text-zinc-400 block">Interview Rate</span>
              <span className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400">
                {applications.length > 0
                  ? Math.round(
                      (applications.filter((a) => ['Interview', 'Offer'].includes(a.status)).length /
                        applications.length) *
                        100
                    )
                  : 0}
                %
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-[#18181b] border border-zinc-200/90 dark:border-zinc-800/90 rounded-lg p-4 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
              <span className="font-semibold text-[10px] uppercase tracking-wider text-zinc-500">
                Telegram Bot
              </span>
              <Send size={13} className="text-sky-500" />
            </div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
              Morning Briefing 08:30
            </h3>
            <p className="text-[11px] text-zinc-400">
              Ringkasan lamaran harian dan agenda wawancara terkirim otomatis.
            </p>
          </div>

          <div className="mt-3">
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="w-full py-1.5 text-center text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center gap-1.5 transition-colors"
            >
              <Settings size={12} />
              <span>Pengaturan Bot</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

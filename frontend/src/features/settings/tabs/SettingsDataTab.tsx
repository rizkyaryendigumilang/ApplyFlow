import { useEffect, useState, type ChangeEvent } from 'react';
import { CheckCircle2, Download, RotateCcw, Upload } from 'lucide-react';
import { isOfflineMode, pb } from '../../../lib/pocketbase';
import type {
  Application,
  ApplicationEvent,
  CandidateProfile,
  CVArtifact,
  Interview,
  JobLead,
  OfferRecord,
} from '../../../lib/pb-types';
import type { CRMPreferences } from '../../../hooks/usePreferences';
import type { StoredOfferPackage } from '../../../hooks/useOffers';
import {
  downloadLatestAutoBackup,
  exportApplicationsToCSV,
  exportFullBackupJSON,
  getAutoBackupConfig,
  getLatestAutoBackupSnapshot,
  parseCSVToApplications,
  saveAutoBackupConfig,
  saveAutoBackupSnapshot,
  triggerDownload,
  type AutoBackupConfig,
  type AutoBackupSnapshot,
  type BackupDataPayload,
} from '../../../lib/data-transfer';

interface SettingsDataTabProps {
  applications: Application[];
  cvs: CVArtifact[];
  interviews: Interview[];
  offers?: StoredOfferPackage[];
  leads?: JobLead[];
  profile: CandidateProfile;
  preferences: CRMPreferences;
  resetPreferences: () => void;
  onImportApplications?: (imported: Partial<Application>[]) => Promise<void> | void;
  onRestoreBackup?: (payload: BackupDataPayload) => Promise<string>;
  onResetToSeed?: () => void;
}

function mapOffersToBackup(items: StoredOfferPackage[] = []): OfferRecord[] {
  return items.map((o) => ({
    id: o.id,
    application: o.application,
    company: o.company,
    position: o.position,
    placementType: o.placementType,
    workMode: o.workMode,
    baseSalary: o.baseSalary,
    fixedAllowance: o.fixedAllowance,
    onCallAllowance: o.onCallAllowance,
    shiftAllowance: o.shiftAllowance,
    wfhAllowance: o.wfhAllowance,
    thrMultiplier: o.thrMultiplier,
    bonusMonths: o.bonusMonths,
    ptkpCategory: o.ptkpCategory,
    hasBpjs: o.hasBpjs,
    monthlyCommuteCost: o.monthlyCommuteCost,
    customTaxRatePercent: o.customTaxRatePercent,
    status: o.status || 'Received',
  }));
}

export function SettingsDataTab({
  applications,
  cvs,
  interviews,
  offers = [],
  leads = [],
  profile,
  preferences,
  resetPreferences,
  onImportApplications,
  onRestoreBackup,
  onResetToSeed,
}: SettingsDataTabProps) {
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'restore_snapshot' | 'clear_cache' | null>(null);
  const [autoBackupConfig, setAutoBackupConfig] = useState<AutoBackupConfig>(() =>
    getAutoBackupConfig()
  );
  const [latestSnapshot, setLatestSnapshot] = useState<AutoBackupSnapshot | null>(() =>
    getLatestAutoBackupSnapshot()
  );

  useEffect(() => {
    if (autoBackupConfig.enabled && applications.length > 0) {
      const snap = saveAutoBackupSnapshot({
        applications,
        cvs,
        interviews,
        offers: mapOffersToBackup(offers),
        leads,
        profile,
        preferences,
      });
      if (snap) {
        setLatestSnapshot(snap);
      }
    }
  }, [applications, cvs, interviews, offers, leads, profile, preferences, autoBackupConfig.enabled]);

  const handleExportCSV = () => {
    const csv = exportApplicationsToCSV(applications);
    const dateStr = new Date().toISOString().slice(0, 10);
    triggerDownload(csv, `junction-applications-${dateStr}.csv`, 'text/csv');
  };

  const handleExportJSON = async () => {
    let events: ApplicationEvent[] = [];
    if (!isOfflineMode() && pb.authStore.isValid) {
      try {
        events = await pb.collection('application_events').getFullList<ApplicationEvent>({
          sort: '-created',
          requestKey: null,
        });
      } catch {
        events = [];
      }
    }
    const json = exportFullBackupJSON({
      applications,
      cvs,
      interviews,
      offers: mapOffersToBackup(offers),
      leads,
      events,
      profile,
      preferences,
    });
    const dateStr = new Date().toISOString().slice(0, 10);
    triggerDownload(json, `junction-backup-${dateStr}.json`, 'application/json');
  };

  const handleToggleAutoBackup = (enabled: boolean) => {
    const updated = saveAutoBackupConfig({ enabled });
    setAutoBackupConfig(updated);
    if (enabled) {
      const snap = saveAutoBackupSnapshot({
        applications,
        cvs,
        interviews,
        offers: mapOffersToBackup(offers),
        leads,
        profile,
        preferences,
      });
      if (snap) setLatestSnapshot(snap);
    }
  };

  const handleUpdateFrequency = (frequency: 'realtime' | 'daily' | 'weekly') => {
    const updated = saveAutoBackupConfig({ frequency });
    setAutoBackupConfig(updated);
  };

  const executeRestoreFromLatestSnapshot = async () => {
    if (!latestSnapshot?.payload?.applications) {
      setImportStatus('Tidak ada snapshot otomatis yang tersimpan.');
      setConfirmAction(null);
      return;
    }
    setConfirmAction(null);
    if (onRestoreBackup) {
      const msg = await onRestoreBackup(latestSnapshot.payload);
      setImportStatus(msg);
    } else if (onImportApplications) {
      await onImportApplications(latestSnapshot.payload.applications);
      setImportStatus(
        `Berhasil memulihkan ${latestSnapshot.payload.applications.length} lamaran dari snapshot cadangan otomatis.`
      );
    }
  };

  const handleRestoreFromLatestSnapshot = () => {
    if (!latestSnapshot?.payload?.applications) {
      setImportStatus('Tidak ada snapshot otomatis yang tersimpan.');
      return;
    }
    setConfirmAction('restore_snapshot');
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      const text = event.target?.result as string;
      if (!text) return;

      try {
        if (file.name.endsWith('.json')) {
          const parsed = JSON.parse(text) as BackupDataPayload;
          if (Array.isArray(parsed.applications)) {
            if (onRestoreBackup) {
              const msg = await onRestoreBackup(parsed);
              setImportStatus(msg);
            } else if (onImportApplications) {
              await onImportApplications(parsed.applications);
              setImportStatus(
                `Berhasil mengimpor ${parsed.applications.length} lamaran dari backup JSON.`
              );
            }
          } else {
            setImportStatus('Format JSON tidak sesuai format backup ApplyFlow.');
          }
        } else if (file.name.endsWith('.csv')) {
          const parsed = parseCSVToApplications(text);
          if (parsed.length > 0 && onImportApplications) {
            await onImportApplications(parsed);
            setImportStatus(`Berhasil mengimpor ${parsed.length} baris spreadsheet (duplikat dilewati otomatis).`);
          } else {
            setImportStatus('Tidak ada baris valid yang ditemukan dalam file CSV.');
          }
        }
      } catch (err: unknown) {
        setImportStatus(err instanceof Error ? err.message : 'Gagal membaca file');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="settings-panel">
      <div className="panel-title">
        <h2>Data, Storage & Auto-Sync Backup</h2>
        <p>
          Pencadangan data berlapis: Lapisan 1 untuk penggunaan pribadi (CSV), Lapisan 2 untuk sistem (JSON), dan mesin Auto-Sync otomatis.
        </p>
      </div>

      {/* Real-time Auto-Sync Backup Engine */}
      <div className="settings-card" style={{ borderLeft: '3px solid #18181b' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <span className="eyebrow" style={{ color: '#18181b' }}>
              SINKRONISASI OTOMATIS
            </span>
            <h3 style={{ margin: '4px 0 6px' }}>Auto-Sync Backup Snapshot</h3>
            <p className="setting-desc" style={{ maxWidth: '640px' }}>
              Sistem secara otomatis membuat dan menyegarkan snapshot cadangan data Anda setiap kali terjadi mutasi lamaran, pembaruan status, atau catatan baru. Anda tidak perlu lagi khawatir lupa mem-backup data secara manual.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                font: "11px 'DM Mono'",
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 10px',
                borderRadius: '20px',
                background: autoBackupConfig.enabled ? '#f4f4f5' : '#fafafa',
                color: autoBackupConfig.enabled ? '#18181b' : '#71717a',
                border: '1px solid #e4e4e7',
              }}
            >
              <span
                style={{
                  width: '7px',
                  height: '7px',
                  borderRadius: '50%',
                  background: autoBackupConfig.enabled ? '#10b981' : '#71717a',
                }}
              />
              {autoBackupConfig.enabled ? 'Auto-Sync Aktif' : 'Non-Aktif'}
            </span>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 0',
            borderTop: '1px solid #ebece6',
            marginTop: '12px',
          }}
        >
          <div>
            <strong style={{ fontSize: '13px', display: 'block', color: '#202320' }}>
              Aktifkan Pencadangan Otomatis Berkelanjutan
            </strong>
            <span style={{ fontSize: '11px', color: '#777c73' }}>
              Menyimpan snapshot mutakhir secara lokal dan merefresh data backup di latar belakang.
            </span>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              checked={autoBackupConfig.enabled}
              onChange={(e) => handleToggleAutoBackup(e.target.checked)}
            />
            <span className="slider round" />
          </label>
        </div>

        {autoBackupConfig.enabled && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', paddingTop: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
              <span style={{ fontSize: '12px', color: '#555e50' }}>Frekuensi Auto-Sync:</span>
              <div style={{ display: 'flex', gap: '6px' }}>
                {(['realtime', 'daily', 'weekly'] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => handleUpdateFrequency(freq)}
                    className={
                      autoBackupConfig.frequency === freq
                        ? 'primary compact-btn'
                        : 'secondary compact-btn'
                    }
                    style={{ fontSize: '11px', textTransform: 'capitalize', padding: '4px 10px' }}
                  >
                    {freq === 'realtime'
                      ? 'Real-time (Tiap Mutasi)'
                      : freq === 'daily'
                      ? 'Harian (24 Jam)'
                      : 'Mingguan'}
                  </button>
                ))}
              </div>
            </div>

            {latestSnapshot && (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 p-3.5 flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-500 flex-shrink-0" />
                  <span className="text-xs text-zinc-700 dark:text-zinc-300">
                    Snapshot terbaru tersimpan:{' '}
                    <b className="font-mono">
                      {new Date(latestSnapshot.timestamp).toLocaleTimeString('id-ID', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}{' '}
                      ({latestSnapshot.applicationCount} lamaran)
                    </b>
                  </span>
                </div>

                <div className="flex gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => downloadLatestAutoBackup('csv')}
                    className="secondary compact-btn inline-flex items-center gap-1 text-[11px] px-2.5 py-1"
                  >
                    <Download size={12} /> Unduh Snapshot CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadLatestAutoBackup('json')}
                    className="secondary compact-btn inline-flex items-center gap-1 text-[11px] px-2.5 py-1"
                  >
                    <Download size={12} /> Unduh Snapshot JSON
                  </button>
                  {confirmAction === 'restore_snapshot' ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void executeRestoreFromLatestSnapshot()}
                        className="primary compact-btn text-[11px] px-2.5 py-1"
                      >
                        Ya, Pulihkan
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmAction(null)}
                        className="secondary compact-btn text-[11px] px-2.5 py-1"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleRestoreFromLatestSnapshot}
                      className="secondary compact-btn inline-flex items-center gap-1 text-[11px] px-2.5 py-1 text-emerald-700 dark:text-emerald-400"
                    >
                      <RotateCcw size={12} /> Pulihkan
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Two-Tier Export Cards */}
      <div className="settings-card">
        <h3>Ekspor Data Berlapis (Two-Tier Export)</h3>
        <p className="setting-desc">
          Pilih format cadangan sesuai peruntukan: <strong>Lapisan 1 (CSV)</strong> untuk keperluan pribadi dan spreadsheet, atau <strong>Lapisan 2 (JSON)</strong> untuk arsip sistem relasional lengkap.
        </p>

        <div className="export-cards-grid">
          <div className="export-action-card">
            <div>
              <div className="flex items-center gap-1.5 mb-1.5">
                <span className="text-[10px] font-mono bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 px-2 py-0.5 rounded font-semibold">
                  LAPISAN 1 · PRIBADI
                </span>
              </div>
              <strong className="text-sm text-zinc-900 dark:text-zinc-100">Personal Spreadsheet (CSV)</strong>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 mb-3 leading-relaxed">
                Format ringan 10+ kolom siap dibuka di Microsoft Excel, Google Sheets, atau dicetak sebagai catatan kerja fisik pribadi (Company, Position, Salary, Status, Recruiter Contact, Notes).
              </p>
            </div>
            <button type="button" className="primary compact-btn" onClick={handleExportCSV}>
              <Download size={14} /> Download CSV Pribadi ({applications.length} Baris)
            </button>
          </div>

          <div className="export-action-card">
            <div>
              <div className="flex items-center gap-1.5 mb-1.5">
                <span className="text-[10px] font-mono bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 px-2 py-0.5 rounded font-semibold">
                  LAPISAN 2 · SISTEM
                </span>
              </div>
              <strong className="text-sm text-zinc-900 dark:text-zinc-100">Full Relational JSON Backup</strong>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 mb-3 leading-relaxed">
                Arsip database lengkap berisi profil kandidat, lamaran, penawaran gaji (Offers & THP), jadwal wawancara, metrik CV, leads AI, dan jejak audit aktivitas untuk pemulihan bencana (*disaster recovery*).
              </p>
            </div>
            <button type="button" className="secondary compact-btn" onClick={handleExportJSON}>
              <Download size={14} /> Download Full JSON Backup
            </button>
          </div>
        </div>
      </div>

      <div className="settings-card">
        <h3>Impor Data (Import CSV / JSON)</h3>
        <p className="setting-desc">
          Unggah file spreadsheet CSV pribadi atau backup JSON untuk menambahkan atau memulihkan data ke dalam sistem.
        </p>
        <div className="import-box">
          <Upload size={24} />
          <div>
            <label className="upload-trigger-btn">
              <span>Pilih File CSV atau JSON</span>
              <input
                type="file"
                accept=".csv,.json"
                style={{ display: 'none' }}
                onChange={handleFileUpload}
              />
            </label>
            <small>Mendukung file .csv hasil ekspor Excel/Sheets atau backup .json ApplyFlow.</small>
          </div>
        </div>
        {importStatus && <p className="status-msg">{importStatus}</p>}
      </div>

      <div className="settings-card">
        <h3>Statistik Penyimpanan & Kuota</h3>
        <div className="stats-row">
          <div className="stat-pill">
            <span>Lamaran Aktif</span>
            <b>{applications.length}</b>
          </div>
          <div className="stat-pill">
            <span>Varian CV</span>
            <b>{cvs.length}</b>
          </div>
          <div className="stat-pill">
            <span>Sesi Interview</span>
            <b>{interviews.length}</b>
          </div>
          <div className="stat-pill">
            <span>Database Mode</span>
            <b>{isOfflineMode() ? 'Mode Lokal Browser (Offline)' : 'PocketBase SQLite (WAL)'}</b>
          </div>
        </div>
      </div>

      <div className="settings-card danger-zone">
        <h3 className="danger-text">Zona Bahaya (Danger Zone)</h3>
        <div className="danger-row">
          <div>
            <strong>Bersihkan Cache Lokal</strong>
            <p className="setting-desc">
              Menghapus cache lokal di browser dan memuat ulang state langsung dari database aktif.
            </p>
          </div>
          {confirmAction === 'clear_cache' ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="danger-btn"
                onClick={() => {
                  setConfirmAction(null);
                  onResetToSeed?.();
                }}
              >
                Ya, Bersihkan Cache
              </button>
              <button
                type="button"
                className="secondary compact-btn"
                onClick={() => setConfirmAction(null)}
              >
                Batal
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="danger-btn"
              onClick={() => setConfirmAction('clear_cache')}
            >
              Bersihkan Cache
            </button>
          )}
        </div>
        <div className="danger-row">
          <div>
            <strong>Reset Pengaturan Aplikasi</strong>
            <p className="setting-desc">
              Kembalikan seluruh preferensi CRM dan filter AI Hunter ke pengaturan standar.
            </p>
          </div>
          <button type="button" className="secondary compact-btn" onClick={resetPreferences}>
            Reset Preferensi
          </button>
        </div>
      </div>
    </div>
  );
}

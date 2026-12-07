import { Check, Languages } from 'lucide-react';
import { useI18n } from '../../../lib/i18n';
import type { CRMPreferences } from '../../../hooks/usePreferences';

interface SettingsPreferencesTabProps {
  preferences: CRMPreferences;
  updatePreferences: (updates: Partial<CRMPreferences>) => void;
}

export function SettingsPreferencesTab({
  preferences,
  updatePreferences,
}: SettingsPreferencesTabProps) {
  const { locale, setLocale, t } = useI18n();

  return (
    <div className="settings-panel">
      <div className="panel-title">
        <h2>CRM Preferences</h2>
        <p>Konfigurasi default bahasa sistem, tampilan, mata uang utama, dan ambang batas deteksi ghosting.</p>
      </div>

      {/* Language Selection Scheme Card */}
      <div className="settings-card">
        <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
          <div>
            <h3 className="flex items-center gap-2 m-0 text-sm font-bold text-zinc-900 dark:text-zinc-100">
              <Languages size={17} className="text-emerald-600 dark:text-emerald-400" />
              {t('settings.languageTitle')}
            </h3>
            <p className="setting-desc mt-1">
              {t('settings.languageDesc')}
            </p>
          </div>
          <span className="text-[10px] font-mono font-semibold px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 tracking-wider">
            {locale === 'en' ? 'ENGLISH ACTIVE' : 'INDONESIA AKTIF'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              setLocale('id');
              updatePreferences({ locale: 'id' });
            }}
            className={`flex flex-col items-start p-3.5 rounded-xl border text-left transition-all active:scale-[0.99] ${
              locale === 'id'
                ? 'border-emerald-500 bg-emerald-500/[0.06] ring-1 ring-emerald-500/40'
                : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 hover:border-zinc-300 dark:hover:border-zinc-700'
            }`}
          >
            <div className="flex items-center justify-between w-full">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-zinc-200/80 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200">
                  ID
                </span>
                <strong className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {t('settings.languageId')}
                </strong>
              </div>
              {locale === 'id' && <Check size={15} className="text-emerald-600 dark:text-emerald-400" />}
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-2 leading-relaxed">
              {t('settings.languageIdDesc')}
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setLocale('en');
              updatePreferences({ locale: 'en' });
            }}
            className={`flex flex-col items-start p-3.5 rounded-xl border text-left transition-all active:scale-[0.99] ${
              locale === 'en'
                ? 'border-emerald-500 bg-emerald-500/[0.06] ring-1 ring-emerald-500/40'
                : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 hover:border-zinc-300 dark:hover:border-zinc-700'
            }`}
          >
            <div className="flex items-center justify-between w-full">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-zinc-200/80 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200">
                  EN
                </span>
                <strong className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {t('settings.languageEn')}
                </strong>
              </div>
              {locale === 'en' && <Check size={15} className="text-emerald-600 dark:text-emerald-400" />}
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-2 leading-relaxed">
              {t('settings.languageEnDesc')}
            </p>
          </button>
        </div>
      </div>

      <div className="settings-card">
        <h3>Format & Tampilan Data</h3>
        <div className="form-grid-2">
          <label>
            Default Landing Tab
            <select
              value={preferences.defaultLandingModule}
              onChange={(e) =>
                updatePreferences({
                  defaultLandingModule: e.target.value as CRMPreferences['defaultLandingModule'],
                })
              }
            >
              <option value="pipeline">Opportunity Pipeline (Kanban)</option>
              <option value="jobscout">Auto Job Scout (Multi-Platform Vacancy Radar)</option>
              <option value="jobhunter">Job Hunter AI</option>
              <option value="applyflow">ApplyFlow Generator</option>
              <option value="inbox">Recruitment Inbox</option>
            </select>
          </label>

          <label>
            Mata Uang Utama (Default Currency)
            <select
              value={preferences.currency}
              onChange={(e) =>
                updatePreferences({
                  currency: e.target.value as CRMPreferences['currency'],
                })
              }
            >
              <option value="IDR">IDR - Indonesian Rupiah (Rp)</option>
              <option value="USD">USD - US Dollar ($)</option>
              <option value="SGD">SGD - Singapore Dollar (S$)</option>
              <option value="EUR">EUR - Euro (€)</option>
            </select>
          </label>
        </div>

        <div className="form-grid-2">
          <label>
            Periode Gaji Default
            <select
              value={preferences.salaryPeriod}
              onChange={(e) =>
                updatePreferences({
                  salaryPeriod: e.target.value as CRMPreferences['salaryPeriod'],
                })
              }
            >
              <option value="monthly">Bulanan (Monthly / Take Home Pay)</option>
              <option value="annual">Tahunan (Annual / Gross)</option>
            </select>
          </label>

          <label>
            Kepadatan Baris Tabel (Table Density)
            <select
              value={preferences.tableDensity}
              onChange={(e) =>
                updatePreferences({
                  tableDensity: e.target.value as CRMPreferences['tableDensity'],
                })
              }
            >
              <option value="comfortable">Comfortable (Lapang)</option>
              <option value="compact">Compact (Padat)</option>
            </select>
          </label>
        </div>
      </div>

      <div className="settings-card">
        <h3>Deteksi Ghosting & Follow-Up</h3>
        <div className="setting-row">
          <div>
            <strong>Ambang Batas Ghosting (Hari)</strong>
            <p className="setting-desc">
              Jumlah hari tanpa respons setelah lamaran dikirim sebelum sistem menandai peringatan tindak lanjut.
            </p>
          </div>
          <div className="setting-control">
            <input
              type="number"
              min={3}
              max={30}
              value={preferences.ghostingThresholdDays}
              onChange={(e) =>
                updatePreferences({ ghostingThresholdDays: parseInt(e.target.value, 10) || 7 })
              }
              className="number-input"
            />
            <span className="unit-label">hari</span>
          </div>
        </div>

        <div className="setting-row">
          <div>
            <strong>Auto-Sync Recruitment Inbox</strong>
            <p className="setting-desc">
              Secara berkala polling event email JobStreet & notifikasi rekrutmen di background.
            </p>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              checked={preferences.autoSyncInbox}
              onChange={(e) => updatePreferences({ autoSyncInbox: e.target.checked })}
            />
            <span className="slider round" />
          </label>
        </div>
      </div>
    </div>
  );
}

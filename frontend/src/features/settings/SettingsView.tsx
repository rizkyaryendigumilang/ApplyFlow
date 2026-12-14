import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  Cpu,
  Database,
  Info,
  Layers,
  LogOut,
  Palette,
  RefreshCw,
  Search,
  ShieldCheck,
  Sliders,
  User,
  X,
} from 'lucide-react';
import { clearSession, pb } from '../../lib/pocketbase';
import type { Application, CVArtifact, Interview } from '../../lib/pb-types';
import { useCandidateProfile } from '../../hooks/useCandidateProfile';
import { useCVArtifacts } from '../../hooks/useCVArtifacts';
import { usePreferences } from '../../hooks/usePreferences';
import { useOffers } from '../../hooks/useOffers';
import { useJobLeads } from '../../hooks/useJobLeads';
import type { BackupDataPayload } from '../../lib/data-transfer';
import { AtsResumeFormatterModal } from '../resume-formatter/AtsResumeFormatterModal';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import type { SectionItem, SettingsSection } from './types';
import { SettingsAccountTab } from './tabs/SettingsAccountTab';
import { SettingsPreferencesTab } from './tabs/SettingsPreferencesTab';
import { SettingsAppearanceTab } from './tabs/SettingsAppearanceTab';
import { SettingsAiHunterTab } from './tabs/SettingsAiHunterTab';
import { SettingsIntegrationsTab } from './tabs/SettingsIntegrationsTab';
import { SettingsDataTab } from './tabs/SettingsDataTab';
import { SettingsSecurityTab } from './tabs/SettingsSecurityTab';
import { SettingsAboutTab } from './tabs/SettingsAboutTab';

interface SettingsViewProps {
  applications: Application[];
  cvs: CVArtifact[];
  interviews: Interview[];
  onImportApplications?: (imported: Partial<Application>[]) => Promise<void> | void;
  onRestoreBackup?: (payload: BackupDataPayload) => Promise<string>;
  onResetToSeed?: () => void;
  onNavigateTab?: (tab: 'pipeline' | 'jobhunter' | 'applyflow' | 'inbox') => void;
}

const SECTIONS: SectionItem[] = [
  { id: 'account', label: 'Account & Profile', group: 'General', icon: User, keywords: ['name', 'email', 'avatar', 'password', 'title', 'headline'] },
  { id: 'preferences', label: 'CRM Preferences', group: 'General', icon: Sliders, keywords: ['currency', 'salary', 'ghosting', 'landing', 'density', 'days', 'language', 'bahasa', 'locale', 'english', 'inggris'] },
  { id: 'appearance', label: 'Appearance & Density', group: 'General', icon: Palette, keywords: ['theme', 'dark', 'light', 'density', 'font', 'spacing'] },
  { id: 'ai-hunter', label: 'AI Hunter & Triage Rules', group: 'Intelligence & Sync', icon: Cpu, keywords: ['skills', 'dealbreakers', 'threshold', 'matching', 'salary floor', 'roles'] },
  { id: 'integrations', label: 'Integrations & Alerts', group: 'Intelligence & Sync', icon: Layers, keywords: ['gmail', 'telegram', 'calendar', 'ics', 'sync', 'jobstreet', 'webhook'] },
  { id: 'data', label: 'Data & Storage', group: 'System', icon: Database, keywords: ['export', 'import', 'csv', 'backup', 'json', 'reset', 'storage', 'quota'] },
  { id: 'security', label: 'Security & Privacy', group: 'System', icon: ShieldCheck, keywords: ['auth', 'encryption', 'aes', 'multi-tenant', 'session', 'token'] },
  { id: 'about', label: 'About & Documentation', group: 'System', icon: Info, keywords: ['version', 'specs', 'glossary', 'architecture', 'agents', 'adr'] },
];

export function SettingsView({
  applications,
  cvs,
  interviews,
  onImportApplications,
  onRestoreBackup,
  onResetToSeed,
}: SettingsViewProps) {
  const [activeSection, setActiveSection] = useState<SettingsSection>('account');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAtsResumeModal, setShowAtsResumeModal] = useState(false);

  const { profile, saveProfile } = useCandidateProfile();
  const { saveCvArtifact, uploadCvFile, deleteCvArtifact, getCvFileUrl } = useCVArtifacts();
  const { preferences, updatePreferences, resetPreferences, savedStatus } = usePreferences();
  const { offers } = useOffers();
  const { leads } = useJobLeads();

  const authDisplayName =
    (pb.authStore.model?.displayName as string) ||
    (pb.authStore.model?.name as string) ||
    '';
  const [accountName, setAccountName] = useState(
    profile.fullName ||
      (authDisplayName && authDisplayName !== 'Administrator' ? authDisplayName : 'Kandidat')
  );
  const [accountEmail, setAccountEmail] = useState(
    (pb.authStore.model?.email as string) || 'Mode Lokal'
  );

  useEffect(() => {
    if (profile.fullName) setAccountName(profile.fullName);
  }, [profile.fullName]);

  useEffect(() => {
    return pb.authStore.onChange(() => {
      setAccountEmail((pb.authStore.model?.email as string) || 'Mode Lokal');
    });
  }, []);

  const userInitials =
    (accountName || 'Kandidat')
      .split(' ')
      .filter(Boolean)
      .map((s: string) => s[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'KA';

  const filteredSections = useMemo(() => {
    if (!searchQuery.trim()) return SECTIONS;
    const q = searchQuery.toLowerCase();
    return SECTIONS.filter(
      (s) => s.label.toLowerCase().includes(q) || s.keywords.some((k) => k.includes(q))
    );
  }, [searchQuery]);

  const groupedSections = useMemo(() => {
    const groups: { [key: string]: SectionItem[] } = {
      General: [],
      'Intelligence & Sync': [],
      System: [],
    };
    filteredSections.forEach((s) => {
      groups[s.group]?.push(s);
    });
    return groups;
  }, [filteredSections]);

  return (
    <div className="settings-page">
      <div className="settings-header">
        <div>
          <span className="eyebrow">SETTINGS &amp; PREFERENCES</span>
          <h1>System Configuration</h1>
          <p className="lede">
            Kelola profil, aturan seleksi AI Job Hunter, integrasi notifikasi, dan data export CRM.
          </p>
        </div>
        <div className="settings-autosave-pill">
          {savedStatus === 'saving' ? (
            <span className="pill-saving">
              <RefreshCw size={12} className="spin" /> Menyimpan...
            </span>
          ) : (
            <span className="pill-saved">
              <Check size={12} /> Tersimpan
            </span>
          )}
        </div>
      </div>

      <div className="settings-layout">
        <aside className="settings-sidebar">
          <div className="settings-search">
            <Search size={14} />
            <input
              type="text"
              placeholder="Cari pengaturan..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search">
                <X size={12} />
              </button>
            )}
          </div>

          <div className="settings-nav">
            {Object.entries(groupedSections).map(([groupTitle, items]) => {
              if (items.length === 0) return null;
              return (
                <div key={groupTitle} className="settings-nav-group">
                  <span className="settings-group-title">{groupTitle}</span>
                  {items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeSection === item.id;
                    return (
                      <button
                        type="button"
                        key={item.id}
                        className={`settings-nav-item ${isActive ? 'active' : ''}`}
                        onClick={() => setActiveSection(item.id)}
                      >
                        <Icon size={16} />
                        <span>{item.label}</span>
                        {isActive && <ChevronRight size={14} className="nav-arrow" />}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>

          <div className="settings-sidebar-footer">
            <div className="user-badge">
              <div className="user-avatar">{userInitials}</div>
              <div className="user-info">
                <strong>{accountName}</strong>
                <span>{accountEmail}</span>
              </div>
            </div>
            <button type="button" className="settings-signout-btn" onClick={clearSession} title="Sign Out">
              <LogOut size={14} />
            </button>
          </div>
        </aside>

        <section className="settings-content">
          <ErrorBoundary key={activeSection}>
            {activeSection === 'account' && (
              <SettingsAccountTab
                profile={profile}
                saveProfile={saveProfile}
                accountName={accountName}
                setAccountName={setAccountName}
                accountEmail={accountEmail}
                userInitials={userInitials}
                onOpenAtsResume={() => setShowAtsResumeModal(true)}
                cvs={cvs}
                onUploadCvFile={uploadCvFile}
                onSaveCvArtifact={saveCvArtifact}
                onDeleteCvArtifact={deleteCvArtifact}
                getCvFileUrl={getCvFileUrl}
              />
            )}

            {activeSection === 'preferences' && (
              <SettingsPreferencesTab
                preferences={preferences}
                updatePreferences={updatePreferences}
              />
            )}

            {activeSection === 'appearance' && <SettingsAppearanceTab />}

            {activeSection === 'ai-hunter' && (
              <SettingsAiHunterTab
                profile={profile}
                saveProfile={saveProfile}
                preferences={preferences}
                updatePreferences={updatePreferences}
              />
            )}

            {activeSection === 'integrations' && (
              <SettingsIntegrationsTab
                applications={applications}
                interviews={interviews}
                preferences={preferences}
                updatePreferences={updatePreferences}
                accountName={accountName}
              />
            )}

            {activeSection === 'data' && (
              <SettingsDataTab
                applications={applications}
                cvs={cvs}
                interviews={interviews}
                offers={offers}
                leads={leads}
                profile={profile}
                preferences={preferences}
                resetPreferences={resetPreferences}
                onImportApplications={onImportApplications}
                onRestoreBackup={onRestoreBackup}
                onResetToSeed={onResetToSeed}
              />
            )}

            {activeSection === 'security' && <SettingsSecurityTab />}

            {activeSection === 'about' && <SettingsAboutTab />}
          </ErrorBoundary>
        </section>
      </div>

      {showAtsResumeModal && (
        <AtsResumeFormatterModal
          isOpen={showAtsResumeModal}
          onClose={() => setShowAtsResumeModal(false)}
          profile={profile}
          onSaveCvArtifact={async (payload) => {
            await saveCvArtifact(payload);
          }}
        />
      )}
    </div>
  );
}

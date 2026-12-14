import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import type { Application, ApplicationDraft, CandidateProfile, CVArtifact, Interview, JobLead, OfferRecord } from './lib/pb-types';
import { getActiveUserId } from './lib/pocketbase';
import { clearGuestLocalData, inspectGuestLocalData } from './lib/storage-scope';
import { syncInterviewReminders } from './lib/native-notifications';
import { useApplications } from './hooks/useApplications';
import { useCVArtifacts } from './hooks/useCVArtifacts';
import { useInterviews } from './hooks/useInterviews';
import { useApplicationEvents } from './hooks/useApplicationEvents';
import { useCandidateProfile } from './hooks/useCandidateProfile';
import { usePreferences, type CRMPreferences } from './hooks/usePreferences';
import { useJobLeads } from './hooks/useJobLeads';
import { useOffers, type StoredOfferPackage } from './hooks/useOffers';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useAppModals } from './hooks/useAppModals';
import { useAppStats } from './hooks/useAppStats';
import { useTheme } from './lib/theme';
import { saveAutoBackupSnapshot, type BackupDataPayload } from './lib/data-transfer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell } from './components/layout/AppShell';
import { AppRouter } from './components/layout/AppRouter';

export type { Module } from './lib/navigation';

const KeyboardShortcutsModal = lazy(() =>
  import('./components/layout/KeyboardShortcutsModal').then((m) => ({
    default: m.KeyboardShortcutsModal,
  }))
);
const AddOpportunityModal = lazy(() =>
  import('./components/layout/AddOpportunityModal').then((m) => ({
    default: m.AddOpportunityModal,
  }))
);
const ApplicationDrawer = lazy(() =>
  import('./features/application-detail/ApplicationDrawer').then((m) => ({
    default: m.ApplicationDrawer,
  }))
);
const FollowUpModal = lazy(() =>
  import('./features/application-detail/FollowUpModal').then((m) => ({
    default: m.FollowUpModal,
  }))
);
const NotificationCenter = lazy(() =>
  import('./features/notifications/NotificationCenter').then((m) => ({
    default: m.NotificationCenter,
  }))
);
const StarCoachModal = lazy(() =>
  import('./features/interview-prep/StarCoachModal').then((m) => ({
    default: m.StarCoachModal,
  }))
);
const AtsResumeFormatterModal = lazy(() =>
  import('./features/resume-formatter/AtsResumeFormatterModal').then((m) => ({
    default: m.AtsResumeFormatterModal,
  }))
);
const GlobalSearchModal = lazy(() =>
  import('./features/search/GlobalSearchModal').then((m) => ({ default: m.GlobalSearchModal }))
);
const OnboardingWizardModal = lazy(() =>
  import('./features/onboarding/OnboardingWizardModal').then((m) => ({
    default: m.OnboardingWizardModal,
  }))
);

function App() {
  useTheme();
  const { applications, loading, error, updateStatus, update, add, remove } = useApplications();
  const { cvs, error: cvError, saveCvArtifact } = useCVArtifacts();
  const { interviews, error: interviewError, addInterview, updateInterview } = useInterviews();
  const { addEvent } = useApplicationEvents();
  const { profile, saveProfile } = useCandidateProfile();
  const { preferences, updatePreferences } = usePreferences();
  const { leads: jobLeads, addLead } = useJobLeads();
  const { offers, addOffer } = useOffers();
  const { canInstall, promptInstall } = usePWAInstall();

  const modals = useAppModals();
  const stats = useAppStats({
    applications,
    interviews,
    jobLeads,
    query: modals.query,
  });

  const activeCloudUserId = getActiveUserId();
  const [guestMigrationVersion, setGuestMigrationVersion] = useState(0);
  const [guestMigrationDismissed, setGuestMigrationDismissed] = useState(false);
  const [isMigratingGuest, setIsMigratingGuest] = useState(false);
  const [guestMigrationMessage, setGuestMigrationMessage] = useState<string | null>(null);

  const guestSnapshot = useMemo(
    () => (activeCloudUserId ? inspectGuestLocalData() : null),
    [activeCloudUserId, guestMigrationVersion]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    void syncInterviewReminders(
      interviews,
      Boolean(preferences.notifyBrowserPush),
      preferences.interviewReminderHours || 24
    );
  }, [interviews, preferences.notifyBrowserPush, preferences.interviewReminderHours]);

  const toBackupOffers = useCallback(
    (items: StoredOfferPackage[]): OfferRecord[] =>
      items.map((o) => ({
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
      })),
    []
  );

  useEffect(() => {
    if (!loading && applications.length > 0) {
      saveAutoBackupSnapshot({
        applications,
        cvs,
        interviews,
        offers: toBackupOffers(offers),
        leads: jobLeads,
        profile,
        preferences,
      });
    }
  }, [applications, cvs, interviews, offers, jobLeads, profile, preferences, loading, toBackupOffers]);

  const handleRestoreBackup = useCallback(
    async (payload: BackupDataPayload): Promise<string> => {
      const appKey = (company?: string, position?: string, sentAt?: string) =>
        `${(company || '').trim().toLowerCase()}|${(position || '').trim().toLowerCase()}|${(sentAt || '').slice(0, 10)}`;

      const existingKeys = new Set(
        applications.map((a) => appKey(a.company, a.position, a.sentAt))
      );
      const idMap = new Map<string, string>();
      let restoredApps = 0;
      let skippedApps = 0;

      for (const item of payload.applications || []) {
        const key = appKey(item.company, item.position, item.sentAt);
        const existingMatch = applications.find(
          (a) => appKey(a.company, a.position, a.sentAt) === key
        );
        if (existingKeys.has(key)) {
          if (item.id && existingMatch) idMap.set(item.id, existingMatch.id);
          skippedApps++;
          continue;
        }
        existingKeys.add(key);
        const draft: ApplicationDraft = {
          company: item.company || 'Unknown Company',
          position: item.position || 'Engineer',
          location: item.location || 'Jakarta',
          type: item.type || 'In-house',
          mode: item.mode || 'Hybrid',
          salaryMin: item.salaryMin || 0,
          salaryMax: item.salaryMax || 0,
          salaryPeriod: item.salaryPeriod || 'monthly',
          pay: item.pay,
          sent: item.sent,
          status: item.status || 'Wishlist',
          sentAt: item.sentAt || new Date().toISOString().slice(0, 10),
          cvVersion: item.cvVersion || 'CV-General-v1',
          link: item.link,
          contactName: item.contactName,
          contact: item.contact,
          jobSource: item.jobSource || 'Other',
          applicationMethod: item.applicationMethod || 'Manual',
          notes: item.notes,
        };
        const created = await add(draft);
        if (item.id && created?.id) idMap.set(item.id, created.id);
        restoredApps++;
      }

      const restoredSections: string[] = [];
      if (payload.profile && typeof payload.profile === 'object') {
        const { id: _id, owner: _owner, ...profileRest } = payload.profile as CandidateProfile;
        await saveProfile(profileRest);
        restoredSections.push('profil kandidat');
      }
      if (payload.preferences && typeof payload.preferences === 'object') {
        updatePreferences(payload.preferences as Partial<CRMPreferences>);
        restoredSections.push('preferensi');
      }

      let restoredInterviews = 0;
      const existingIntKeys = new Set(
        interviews.map((i) => `${i.application}|${i.round}|${(i.scheduledAt || '').slice(0, 16)}`)
      );
      for (const iv of (payload.interviews || []) as Interview[]) {
        const mappedApp = (iv.application && idMap.get(iv.application)) || iv.application || '';
        const iKey = `${mappedApp}|${iv.round}|${(iv.scheduledAt || '').slice(0, 16)}`;
        if (existingIntKeys.has(iKey) || !mappedApp) continue;
        existingIntKeys.add(iKey);
        const { id: _ivId, owner: _ivOwner, ...ivDraft } = iv;
        await addInterview({ ...ivDraft, application: mappedApp });
        restoredInterviews++;
      }
      if (restoredInterviews > 0) restoredSections.push(`${restoredInterviews} interview`);

      let restoredOffers = 0;
      const existingOfferKeys = new Set(
        offers.map((o) => `${o.company.trim().toLowerCase()}|${o.position.trim().toLowerCase()}`)
      );
      for (const off of payload.offers || []) {
        const oKey = `${(off.company || '').trim().toLowerCase()}|${(off.position || '').trim().toLowerCase()}`;
        if (existingOfferKeys.has(oKey)) continue;
        existingOfferKeys.add(oKey);
        await addOffer({
          name: `${off.company} - ${off.position}`,
          company: off.company,
          position: off.position,
          application: (off.application && idMap.get(off.application)) || off.application,
          placementType: off.placementType || 'In-house',
          workMode: off.workMode || 'Remote',
          baseSalary: Number(off.baseSalary) || 0,
          fixedAllowance: Number(off.fixedAllowance) || 0,
          onCallAllowance: Number(off.onCallAllowance) || 0,
          shiftAllowance: Number(off.shiftAllowance) || 0,
          wfhAllowance: Number(off.wfhAllowance) || 0,
          thrMultiplier: off.thrMultiplier ?? 1,
          bonusMonths: off.bonusMonths ?? 0,
          hasBpjs: off.hasBpjs ?? true,
          ptkpCategory: off.ptkpCategory || 'TK/0',
          customTaxRatePercent: off.customTaxRatePercent,
          monthlyCommuteCost: Number(off.monthlyCommuteCost) || 0,
          status: off.status || 'Received',
        });
        restoredOffers++;
      }
      if (restoredOffers > 0) restoredSections.push(`${restoredOffers} offer`);

      let restoredLeads = 0;
      const existingLeadKeys = new Set(
        jobLeads.map((l) => `${l.company.trim().toLowerCase()}|${l.title.trim().toLowerCase()}|${l.url || ''}`)
      );
      for (const ld of (payload.leads || []) as JobLead[]) {
        const lKey = `${(ld.company || '').trim().toLowerCase()}|${(ld.title || '').trim().toLowerCase()}|${ld.url || ''}`;
        if (existingLeadKeys.has(lKey)) continue;
        existingLeadKeys.add(lKey);
        const { id: _ldId, owner: _ldOwner, created: _c, updated: _u, ...leadDraft } = ld;
        await addLead(leadDraft);
        restoredLeads++;
      }
      if (restoredLeads > 0) restoredSections.push(`${restoredLeads} leads`);

      let restoredCvs = 0;
      const existingCvVersions = new Set(cvs.map((c) => (c.version || '').trim().toLowerCase()));
      for (const cv of (payload.cvs || []) as CVArtifact[]) {
        const ver = (cv.version || '').trim();
        if (!ver || existingCvVersions.has(ver.toLowerCase())) continue;
        existingCvVersions.add(ver.toLowerCase());
        await saveCvArtifact({
          version: ver,
          label: cv.label || ver,
          targetRole: cv.targetRole,
          isMaster: Boolean(cv.isMaster),
          atsScore: cv.atsScore,
          content: cv.content,
        });
        restoredCvs++;
      }
      if (restoredCvs > 0) restoredSections.push(`${restoredCvs} CV`);

      const suffix = restoredSections.length ? `, plus ${restoredSections.join(', ')}` : '';
      const skipNote = skippedApps > 0 ? ` (${skippedApps} duplikat dilewati)` : '';
      return `Pemulihan selesai: ${restoredApps} lamaran baru ditambahkan${skipNote}${suffix}.`;
    },
    [applications, cvs, interviews, offers, jobLeads, add, saveProfile, updatePreferences, addInterview, addOffer, addLead, saveCvArtifact]
  );

  const handleMigrateGuestToCloud = useCallback(async () => {
    if (!guestSnapshot?.hasData || isMigratingGuest) return;
    setIsMigratingGuest(true);
    try {
      const msg = await handleRestoreBackup(guestSnapshot.payload as BackupDataPayload);
      clearGuestLocalData();
      setGuestMigrationVersion((v) => v + 1);
      setGuestMigrationDismissed(true);
      setGuestMigrationMessage(`Migrasi Mode Lokal selesai: ${msg}`);
    } catch (err) {
      setGuestMigrationMessage(
        err instanceof Error ? `Gagal migrasi data lokal: ${err.message}` : 'Gagal migrasi data lokal.'
      );
    } finally {
      setIsMigratingGuest(false);
    }
  }, [guestSnapshot, isMigratingGuest, handleRestoreBackup]);

  const activeDrawer = useMemo(
    () => (modals.drawerId ? applications.find((a) => a.id === modals.drawerId) ?? null : null),
    [applications, modals.drawerId]
  );

  return (
    <>
      <AppShell
        currentModule={modals.module}
        onNavigate={modals.navigateTo}
        counts={stats.sidebarCounts}
        isSidebarCollapsed={modals.isSidebarCollapsed}
        onToggleCollapse={modals.toggleSidebarCollapse}
        isMobileSidebarOpen={modals.isMobileSidebarOpen}
        onOpenMobileSidebar={() => modals.setIsMobileSidebarOpen(true)}
        onCloseMobileSidebar={() => modals.setIsMobileSidebarOpen(false)}
        view={modals.view}
        onViewChange={modals.setView}
        query={modals.query}
        onQueryChange={modals.setQuery}
        searchInputRef={modals.searchInputRef}
        onOpenAddModal={() => modals.setShowAdd(true)}
        onOpenSearch={() => modals.setIsGlobalSearchOpen(true)}
        onOpenOnboarding={() => modals.setIsOnboardingOpen(true)}
        onOpenNotifications={() => modals.setIsNotificationOpen(true)}
        onOpenShortcuts={() => modals.setIsShortcutsOpen(true)}
        canInstallPWA={canInstall}
        onInstallPWA={promptInstall}
        unreadAlertsCount={stats.unreadAlertsCount}
        loading={loading}
      >
        {guestMigrationMessage && (
          <div className="mb-4 px-4 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-3">
            <span>{guestMigrationMessage}</span>
            <button
              type="button"
              onClick={() => setGuestMigrationMessage(null)}
              className="font-semibold underline shrink-0"
            >
              Tutup
            </button>
          </div>
        )}

        {activeCloudUserId && guestSnapshot?.hasData && !guestMigrationDismissed && !guestMigrationMessage && (
          <div className="mb-4 px-4 py-3 rounded-xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/80 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <strong className="block font-semibold">Data Mode Lokal (Offline) Terdeteksi</strong>
              <span className="text-[11px] opacity-90">
                Tersimpan {guestSnapshot.applicationCount} lamaran, {guestSnapshot.interviewCount} interview, dan {guestSnapshot.leadCount} lead di browser ini. Gabungkan ke akun Cloud Anda?
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isMigratingGuest}
                onClick={() => void handleMigrateGuestToCloud()}
                className="px-3 py-1.5 rounded-lg bg-amber-900 text-white hover:bg-amber-800 text-[11px] font-semibold disabled:opacity-50"
              >
                {isMigratingGuest ? 'Memigrasikan...' : 'Gabungkan ke Akun Cloud'}
              </button>
              <button
                type="button"
                onClick={() => setGuestMigrationDismissed(true)}
                className="px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 text-[11px] font-medium hover:bg-amber-100/60 dark:hover:bg-amber-900/30"
              >
                Nanti
              </button>
            </div>
          </div>
        )}

        <AppRouter
          module={modals.module}
          applications={applications}
          filtered={stats.filtered}
          cvs={cvs}
          interviews={interviews}
          jobLeads={jobLeads}
          metrics={stats.metrics}
          followups={stats.followups}
          loading={loading}
          hasDataError={Boolean(error || cvError || interviewError)}
          view={modals.view}
          query={modals.query}
          promotedLead={modals.promotedLead}
          evaluatorPrefill={modals.evaluatorPrefill}
          onResetQuery={() => modals.setQuery('')}
          onNavigate={modals.navigateTo}
          onSelectApplication={modals.openDrawer}
          onOpenAddModal={() => modals.setShowAdd(true)}
          onOpenFollowUp={modals.setFollowUpApp}
          onOpenAtsResume={() => modals.setIsAtsResumeOpen(true)}
          onOpenStarCoach={(company, position) => modals.setStarCoachParams({ company, position })}
          onAddApplication={add}
          onUpdateApplication={update}
          onUpdateStatus={updateStatus}
          onRestoreBackup={handleRestoreBackup}
          onAddInterview={addInterview}
          onSetPromotedLead={modals.setPromotedLead}
          onSetEvaluatorPrefill={modals.setEvaluatorPrefill}
        />
      </AppShell>

      <ErrorBoundary fallback={null}>
        <Suspense fallback={null}>
          {activeDrawer && (
            <ApplicationDrawer
              application={activeDrawer}
              onClose={modals.closeDrawer}
              onUpdateStatus={updateStatus}
              onUpdate={update}
              onOpenFollowUp={modals.setFollowUpApp}
              onDelete={remove}
              interviews={interviews}
              onAddInterview={addInterview}
              onUpdateInterview={updateInterview}
            />
          )}

          {modals.showAdd && (
            <AddOpportunityModal onClose={() => modals.setShowAdd(false)} onAdd={add} />
          )}

          {modals.followUpApp && (
            <FollowUpModal
              application={modals.followUpApp}
              onClose={() => modals.setFollowUpApp(null)}
              onLogFollowUp={async (appId, nextFollowUpDate, note) => {
                await update(appId, { nextFollowUp: nextFollowUpDate });
                await addEvent({
                  application: appId,
                  eventType: 'recruiter_contacted',
                  sourcePlatform: 'manual',
                  rawSubject: 'Follow-Up Anti-Ghosting Terkirim',
                  evidenceSnippet: note,
                });
              }}
            />
          )}

          {modals.isNotificationOpen && (
            <NotificationCenter
              isOpen={true}
              onClose={() => modals.setIsNotificationOpen(false)}
              applications={applications}
              interviews={interviews}
              onSelectApplication={(app: Application) => {
                modals.openDrawer(app);
                modals.navigateTo('pipeline');
              }}
            />
          )}

          {modals.isAtsResumeOpen && (
            <AtsResumeFormatterModal
              isOpen={true}
              onClose={() => modals.setIsAtsResumeOpen(false)}
              profile={profile}
              onSaveCvArtifact={async (payload) => {
                await saveCvArtifact(payload);
              }}
            />
          )}

          {modals.starCoachParams && (() => {
            const matchedApp = applications.find(
              (a) =>
                a.company.toLowerCase() === modals.starCoachParams?.company.toLowerCase() &&
                a.position.toLowerCase() === modals.starCoachParams?.position.toLowerCase()
            );
            const linkedInterview =
              (matchedApp && interviews.find((i) => i.application === matchedApp.id)) || null;
            return (
              <StarCoachModal
                isOpen={true}
                interview={linkedInterview}
                companyName={modals.starCoachParams.company}
                roleTitle={modals.starCoachParams.position}
                onSaveStories={
                  linkedInterview
                    ? async (stories) => {
                        await updateInterview(linkedInterview.id, {
                          starStories: stories,
                          questions: stories.map((s) => s.question).filter(Boolean),
                        });
                      }
                    : matchedApp
                    ? async (stories) => {
                        await addInterview({
                          application: matchedApp.id,
                          round: 'STAR Prep',
                          scheduledAt: '',
                          status: 'Scheduled',
                          questions: stories.map((s) => s.question).filter(Boolean),
                          starStories: stories,
                        });
                      }
                    : undefined
                }
                onClose={() => modals.setStarCoachParams(null)}
              />
            );
          })()}

          {modals.isGlobalSearchOpen && (
            <GlobalSearchModal
              isOpen={true}
              onClose={() => modals.setIsGlobalSearchOpen(false)}
              applications={applications}
              interviews={interviews}
              jobLeads={jobLeads}
              onSelectApplication={(app: Application) => {
                modals.openDrawer(app);
                modals.navigateTo('pipeline');
              }}
            />
          )}

          {modals.isOnboardingOpen && (
            <OnboardingWizardModal
              isOpen={true}
              onClose={() => modals.setIsOnboardingOpen(false)}
              onComplete={(data) => {
                void saveProfile({
                  targetRoles: data.targetRole ? [data.targetRole] : profile.targetRoles,
                  minSalary: data.expectedSalary,
                  preferredModes: [data.workMode],
                  location: data.targetLocation,
                });
                updatePreferences({
                  telegramEnabled: data.telegramBriefing,
                  notifyDailyMorningBriefing: data.telegramBriefing,
                  autoSyncInbox: data.gmailAutoSync,
                });
                modals.setIsOnboardingOpen(false);
                modals.navigateTo('cockpit');
              }}
            />
          )}

          {modals.isShortcutsOpen && (
            <KeyboardShortcutsModal
              isOpen={true}
              onClose={() => modals.setIsShortcutsOpen(false)}
            />
          )}
        </Suspense>
      </ErrorBoundary>
    </>
  );
}

export default App;

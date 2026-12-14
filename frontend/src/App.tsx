import { lazy, Suspense, useCallback, useEffect, useMemo } from 'react';
import type { Application, ApplicationDraft, CandidateProfile, Interview, JobLead, OfferRecord } from './lib/pb-types';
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
import { KeyboardShortcutsModal } from './components/layout/KeyboardShortcutsModal';
import { AddOpportunityModal } from './components/layout/AddOpportunityModal';
import { ApplicationDrawer } from './features/application-detail/ApplicationDrawer';
import { FollowUpModal } from './features/application-detail/FollowUpModal';
import { NotificationCenter } from './features/notifications/NotificationCenter';
import { StarCoachModal } from './features/interview-prep/StarCoachModal';
import { AtsResumeFormatterModal } from './features/resume-formatter/AtsResumeFormatterModal';

export type { Module } from './lib/navigation';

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
  const { cvs, error: cvError } = useCVArtifacts();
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

      const suffix = restoredSections.length ? `, plus ${restoredSections.join(', ')}` : '';
      const skipNote = skippedApps > 0 ? ` (${skippedApps} duplikat dilewati)` : '';
      return `Pemulihan selesai: ${restoredApps} lamaran baru ditambahkan${skipNote}${suffix}.`;
    },
    [applications, interviews, offers, jobLeads, add, saveProfile, updatePreferences, addInterview, addOffer, addLead]
  );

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

      <NotificationCenter
        isOpen={modals.isNotificationOpen}
        onClose={() => modals.setIsNotificationOpen(false)}
        applications={applications}
        interviews={interviews}
        onSelectApplication={(app: Application) => {
          modals.openDrawer(app);
          modals.navigateTo('pipeline');
        }}
      />

      <ErrorBoundary fallback={null}>
        <Suspense fallback={null}>
          <AtsResumeFormatterModal
            isOpen={modals.isAtsResumeOpen}
            onClose={() => modals.setIsAtsResumeOpen(false)}
            profile={profile}
          />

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

          <GlobalSearchModal
            isOpen={modals.isGlobalSearchOpen}
            onClose={() => modals.setIsGlobalSearchOpen(false)}
            applications={applications}
            interviews={interviews}
            jobLeads={jobLeads}
            onSelectApplication={(app: Application) => {
              modals.openDrawer(app);
              modals.navigateTo('pipeline');
            }}
          />

          <OnboardingWizardModal
            isOpen={modals.isOnboardingOpen}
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
        </Suspense>
      </ErrorBoundary>

      <KeyboardShortcutsModal
        isOpen={modals.isShortcutsOpen}
        onClose={() => modals.setIsShortcutsOpen(false)}
      />
    </>
  );
}

export default App;

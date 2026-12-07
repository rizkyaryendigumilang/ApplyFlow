import { lazy, Suspense, useEffect, useMemo } from 'react';
import type { Application } from './lib/pb-types';
import { useApplications } from './hooks/useApplications';
import { useCVArtifacts } from './hooks/useCVArtifacts';
import { useInterviews } from './hooks/useInterviews';
import { useApplicationEvents } from './hooks/useApplicationEvents';
import { useCandidateProfile } from './hooks/useCandidateProfile';
import { usePreferences } from './hooks/usePreferences';
import { useJobLeads } from './hooks/useJobLeads';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useAppModals } from './hooks/useAppModals';
import { useAppStats } from './hooks/useAppStats';
import { useTheme } from './lib/theme';
import { saveAutoBackupSnapshot } from './lib/data-transfer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell } from './components/layout/AppShell';
import { AppRouter } from './components/layout/AppRouter';
import { KeyboardShortcutsModal } from './components/layout/KeyboardShortcutsModal';
import { AddOpportunityModal } from './components/layout/AddOpportunityModal';
import { ApplicationDrawer } from './features/application-detail/ApplicationDrawer';
import { FollowUpModal } from './features/application-detail/FollowUpModal';
import { NotificationCenter } from './features/notifications/NotificationCenter';

export type { Module } from './lib/navigation';

const StarCoachModal = lazy(() =>
  import('./features/interview-prep/StarCoachModal').then((m) => ({ default: m.StarCoachModal }))
);
const GlobalSearchModal = lazy(() =>
  import('./features/search/GlobalSearchModal').then((m) => ({ default: m.GlobalSearchModal }))
);
const OnboardingWizardModal = lazy(() =>
  import('./features/onboarding/OnboardingWizardModal').then((m) => ({
    default: m.OnboardingWizardModal,
  }))
);
const AtsResumeFormatterModal = lazy(() =>
  import('./features/resume-formatter/AtsResumeFormatterModal').then((m) => ({
    default: m.AtsResumeFormatterModal,
  }))
);

function App() {
  useTheme();
  const { applications, loading, error, updateStatus, update, add, remove } = useApplications();
  const { cvs, error: cvError } = useCVArtifacts();
  const { interviews, error: interviewError, addInterview } = useInterviews();
  const { addEvent } = useApplicationEvents();
  const { profile, saveProfile } = useCandidateProfile();
  const { updatePreferences } = usePreferences();
  const { leads: jobLeads } = useJobLeads();
  const { canInstall, promptInstall } = usePWAInstall();

  const modals = useAppModals();
  const stats = useAppStats({
    applications,
    interviews,
    jobLeads,
    query: modals.query,
  });

  useEffect(() => {
    if (!loading && applications.length > 0) {
      saveAutoBackupSnapshot({ applications, cvs, interviews });
    }
  }, [applications, cvs, interviews, loading]);

  const activeDrawer = useMemo(
    () => (modals.drawerId ? applications.find((a) => a.id === modals.drawerId) ?? null : null),
    [applications, modals.drawerId]
  );

  return (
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
        onAddInterview={addInterview}
        onSetPromotedLead={modals.setPromotedLead}
        onSetEvaluatorPrefill={modals.setEvaluatorPrefill}
      />

      {activeDrawer && (
        <ApplicationDrawer
          application={activeDrawer}
          onClose={modals.closeDrawer}
          onUpdateStatus={updateStatus}
          onOpenFollowUp={modals.setFollowUpApp}
          onDelete={remove}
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

          {modals.starCoachParams && (
            <StarCoachModal
              isOpen={true}
              companyName={modals.starCoachParams.company}
              roleTitle={modals.starCoachParams.position}
              onClose={() => modals.setStarCoachParams(null)}
            />
          )}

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
    </AppShell>
  );
}

export default App;

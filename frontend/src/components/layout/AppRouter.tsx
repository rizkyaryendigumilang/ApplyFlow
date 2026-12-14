import { lazy, Suspense } from 'react';
import type { Application, ApplicationDraft, CVArtifact, Interview, JobLead, Status } from '../../lib/pb-types';
import type { Module } from '../../lib/navigation';
import type { AppFollowUpItem, AppMetricTuple } from '../../hooks/useAppStats';
import type { EvaluatorPrefillPayload, PromotedLeadPayload } from '../../hooks/useAppModals';
import type { BackupDataPayload } from '../../lib/data-transfer';
import { getActiveScopeId } from '../../lib/pocketbase';
import { clearLegacyGlobalCache, clearScopedCache } from '../../lib/storage-scope';
import { ErrorBoundary } from '../ErrorBoundary';
import { JobSeekerCockpitView } from '../../features/cockpit/JobSeekerCockpitView';
import { PipelineWorkspaceView } from '../../features/pipeline/PipelineWorkspaceView';

const ApplyFlowView = lazy(() =>
  import('../../features/applyflow/ApplyFlowView').then((m) => ({ default: m.ApplyFlowView }))
);
const JobHunterView = lazy(() =>
  import('../../features/job-hunter/JobHunterView').then((m) => ({ default: m.JobHunterView }))
);
const AutoJobScoutView = lazy(() =>
  import('../../features/job-scout/AutoJobScoutView').then((m) => ({
    default: m.AutoJobScoutView,
  }))
);
const RecruitmentInboxView = lazy(() =>
  import('../../features/recruitment-inbox/RecruitmentInboxView').then((m) => ({
    default: m.RecruitmentInboxView,
  }))
);
const NetworkingView = lazy(() =>
  import('../../features/networking/NetworkingView').then((m) => ({ default: m.NetworkingView }))
);
const LinkedInAssistantView = lazy(() =>
  import('../../features/linkedin-assistant/LinkedInAssistantView').then((m) => ({
    default: m.LinkedInAssistantView,
  }))
);
const SettingsView = lazy(() =>
  import('../../features/settings/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const OfferComparatorView = lazy(() =>
  import('../../features/offer-calculator/OfferComparatorView').then((m) => ({
    default: m.OfferComparatorView,
  }))
);
const AiAgentStudioView = lazy(() =>
  import('../../features/ai-agent-studio/AiAgentStudioView').then((m) => ({
    default: m.AiAgentStudioView,
  }))
);
const UserManagementView = lazy(() =>
  import('../../features/user-management/UserManagementView').then((m) => ({
    default: m.UserManagementView,
  }))
);
const AnalyticsView = lazy(() =>
  import('../../features/analytics/AnalyticsView').then((m) => ({ default: m.AnalyticsView }))
);
const HelpSupportView = lazy(() =>
  import('../../features/help/HelpSupportView').then((m) => ({ default: m.HelpSupportView }))
);
const SystemPagesView = lazy(() =>
  import('../../features/system-pages/SystemPagesView').then((m) => ({
    default: m.SystemPagesView,
  }))
);

function ViewLoadingFallback() {
  return (
    <div className="max-w-7xl mx-auto space-y-6 py-2" aria-busy="true" aria-label="Memuat modul kerja">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2.5">
          <div className="skeleton h-3 w-28" />
          <div className="skeleton h-7 w-64" />
        </div>
        <div className="skeleton h-9 w-36 rounded-lg" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="skeleton-card" />
        <div className="skeleton-card" />
        <div className="skeleton-card" />
        <div className="skeleton-card" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="skeleton-card lg:col-span-7 min-h-[240px]" />
        <div className="skeleton-card lg:col-span-5 min-h-[240px]" />
      </div>
    </div>
  );
}

function ModuleErrorFallback({
  moduleName,
  onNavigateHome,
}: {
  moduleName: string;
  onNavigateHome: () => void;
}) {
  return (
    <div className="max-w-lg mx-auto my-12 p-6 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-zinc-900 text-center space-y-3 shadow-xs">
      <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
        Gagal Memuat Modul ({moduleName})
      </h2>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Terjadi kendala saat merender modul ini. Data lamaran Anda tetap aman dan modul lain masih dapat digunakan.
      </p>
      <div className="flex items-center justify-center gap-2 pt-2">
        <button
          type="button"
          onClick={onNavigateHome}
          className="px-3 py-1.5 rounded-md bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 text-xs font-semibold"
        >
          Kembali ke Cockpit
        </button>
        <button
          type="button"
          onClick={() => location.reload()}
          className="px-3 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200"
        >
          Muat Ulang
        </button>
      </div>
    </div>
  );
}

export interface AppRouterProps {
  module: Module;
  applications: Application[];
  filtered: Application[];
  cvs: CVArtifact[];
  interviews: Interview[];
  jobLeads: JobLead[];
  metrics: AppMetricTuple[];
  followups: AppFollowUpItem[];
  loading: boolean;
  hasDataError: boolean;
  view: 'board' | 'table';
  query: string;
  promotedLead: PromotedLeadPayload | null;
  evaluatorPrefill: EvaluatorPrefillPayload | null;
  onResetQuery: () => void;
  onNavigate: (mod: Module) => void;
  onSelectApplication: (app: Application) => void;
  onOpenAddModal: () => void;
  onOpenFollowUp: (app: Application) => void;
  onOpenAtsResume: () => void;
  onOpenStarCoach: (company: string, position: string) => void;
  onAddApplication: (draft: ApplicationDraft) => Promise<Application>;
  onUpdateApplication?: (id: string, patch: Partial<Application>) => Promise<Application | unknown>;
  onUpdateStatus?: (id: string, status: Status) => Promise<void>;
  onRestoreBackup?: (payload: BackupDataPayload) => Promise<string>;
  onAddInterview: (data: Omit<Interview, 'id'>) => Promise<Interview>;
  onSetPromotedLead: (lead: PromotedLeadPayload | null) => void;
  onSetEvaluatorPrefill: (job: EvaluatorPrefillPayload | null) => void;
}

export function AppRouter({
  module,
  applications,
  filtered,
  cvs,
  interviews,
  jobLeads,
  metrics,
  followups,
  loading,
  hasDataError,
  view,
  query,
  promotedLead,
  evaluatorPrefill,
  onResetQuery,
  onNavigate,
  onSelectApplication,
  onOpenAddModal,
  onOpenFollowUp,
  onOpenAtsResume,
  onOpenStarCoach,
  onAddApplication,
  onUpdateApplication,
  onUpdateStatus,
  onRestoreBackup,
  onAddInterview,
  onSetPromotedLead,
  onSetEvaluatorPrefill,
}: AppRouterProps) {
  const importBatch = async (imported: Partial<Application>[]) => {
    const appKey = (company?: string, position?: string, sentAt?: string) =>
      `${(company || '').trim().toLowerCase()}|${(position || '').trim().toLowerCase()}|${(sentAt || '').slice(0, 10)}`;
    const existingKeys = new Set(
      applications.map((a) => appKey(a.company, a.position, a.sentAt))
    );
    for (const item of imported) {
      const company = item.company || 'Unknown Company';
      const position = item.position || 'Engineer';
      const sentAt = item.sentAt || new Date().toISOString().slice(0, 10);
      const key = appKey(company, position, sentAt);
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      await onAddApplication({
        company,
        position,
        location: item.location || 'Jakarta',
        type: item.type || 'In-house',
        mode: item.mode || 'Hybrid',
        salaryMin: item.salaryMin || 0,
        salaryMax: item.salaryMax || 0,
        salaryPeriod: item.salaryPeriod || 'monthly',
        pay: item.pay,
        sent: item.sent,
        status: item.status || 'Wishlist',
        sentAt,
        cvVersion: item.cvVersion || 'CV-General-v1',
        link: item.link,
        contactName: item.contactName,
        contact: item.contact,
        jobSource: item.jobSource || 'Other',
        applicationMethod: item.applicationMethod || 'Manual',
        notes: item.notes,
      });
    }
  };

  return (
    <ErrorBoundary
      key={module}
      fallback={
        <ModuleErrorFallback moduleName={module} onNavigateHome={() => onNavigate('cockpit')} />
      }
    >
      <Suspense fallback={<ViewLoadingFallback />}>
        {module === 'cockpit' ? (
          <JobSeekerCockpitView
            applications={applications}
            interviews={interviews}
            jobLeads={jobLeads}
            onNavigateTo={(m) => onNavigate(m as Module)}
            onSelectApplication={(app) => {
              onSelectApplication(app);
              onNavigate('pipeline');
            }}
            onOpenAddModal={onOpenAddModal}
            onOpenStarCoach={onOpenStarCoach}
            onAddInterview={onAddInterview}
            onPromoteLead={(lead) => {
              onSetPromotedLead({
                title: lead.title,
                company: lead.company,
                rawJd: lead.rawJd,
                url: lead.url,
                source: lead.source,
              });
              onNavigate('applyflow');
            }}
          />
        ) : module === 'linkedin' ? (
          <LinkedInAssistantView applications={applications} />
        ) : module === 'ai-studio' ? (
          <AiAgentStudioView
            onPromoteApplication={onAddApplication}
            onNavigateToPipeline={() => onNavigate('pipeline')}
          />
        ) : module === 'analytics' ? (
          <AnalyticsView applications={applications} cvs={cvs} />
        ) : module === 'users' ? (
          <UserManagementView />
        ) : module === 'help' ? (
          <HelpSupportView />
        ) : module === 'system' ? (
          <SystemPagesView onNavigateHome={() => onNavigate('pipeline')} />
        ) : module === 'offers' ? (
          <OfferComparatorView applications={applications} onUpdateApplication={onUpdateApplication} />
        ) : module === 'settings' ? (
          <SettingsView
            applications={applications}
            cvs={cvs}
            interviews={interviews}
            onImportApplications={importBatch}
            onRestoreBackup={onRestoreBackup}
            onResetToSeed={() => {
              clearScopedCache(getActiveScopeId());
              clearLegacyGlobalCache();
              location.reload();
            }}
            onNavigateTab={(tab) => onNavigate(tab as Module)}
          />
        ) : module === 'jobhunter' ? (
          <JobHunterView
            initialData={evaluatorPrefill}
            onPromoteToApplyFlow={(lead) => {
              onSetPromotedLead(lead);
              onNavigate('applyflow');
            }}
            onNavigateToJobScout={() => onNavigate('jobscout')}
            onSaveToMainPipeline={onAddApplication}
          />
        ) : module === 'jobscout' ? (
          <AutoJobScoutView
            onAddApplication={onAddApplication}
            onNavigateToTracker={() => onNavigate('pipeline')}
            onEvaluateInHunter={(job) => {
              onSetEvaluatorPrefill(job);
              onNavigate('jobhunter');
            }}
            onApplyViaApplyFlow={(job) => {
              onSetPromotedLead(job);
              onNavigate('applyflow');
            }}
          />
        ) : module === 'inbox' ? (
          <RecruitmentInboxView
            applications={applications}
            addApplication={onAddApplication}
            onSelectApplication={(app) => {
              onSelectApplication(app);
              onNavigate('pipeline');
            }}
          />
        ) : module === 'networking' ? (
          <NetworkingView />
        ) : module === 'applyflow' ? (
          <ApplyFlowView cvs={cvs} add={onAddApplication} initialData={promotedLead} />
        ) : (
          <PipelineWorkspaceView
            applications={applications}
            filtered={filtered}
            cvs={cvs}
            metrics={metrics}
            followups={followups}
            loading={loading}
            hasDataError={hasDataError}
            view={view}
            query={query}
            onResetQuery={onResetQuery}
            onSelectApplication={onSelectApplication}
            onOpenAddModal={onOpenAddModal}
            onOpenFollowUp={onOpenFollowUp}
            onOpenAtsResume={onOpenAtsResume}
            onNavigate={onNavigate}
            onUpdateStatus={onUpdateStatus}
            onImportApplications={importBatch}
          />
        )}
      </Suspense>
    </ErrorBoundary>
  );
}

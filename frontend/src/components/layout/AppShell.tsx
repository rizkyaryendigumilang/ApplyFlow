import React, { type ReactNode } from 'react';
import type { Module } from '../../lib/navigation';
import { TwentySidebar } from './TwentySidebar';
import { TwentyTopBar } from './TwentyTopBar';

interface AppShellProps {
  currentModule: Module;
  onNavigate: (module: Module) => void;
  counts: {
    pipeline: number;
    jobHunter: number;
    inbox: number;
    offers: number;
  };
  isSidebarCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileSidebarOpen: boolean;
  onOpenMobileSidebar: () => void;
  onCloseMobileSidebar: () => void;
  view: 'board' | 'table';
  onViewChange: (view: 'board' | 'table') => void;
  query: string;
  onQueryChange: (q: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement>;
  onOpenAddModal: () => void;
  onOpenSearch: () => void;
  onOpenOnboarding: () => void;
  onOpenNotifications: () => void;
  onOpenShortcuts: () => void;
  canInstallPWA: boolean;
  onInstallPWA: () => void;
  unreadAlertsCount: number;
  loading: boolean;
  children: ReactNode;
}

export function AppShell({
  currentModule,
  onNavigate,
  counts,
  isSidebarCollapsed,
  onToggleCollapse,
  isMobileSidebarOpen,
  onOpenMobileSidebar,
  onCloseMobileSidebar,
  view,
  onViewChange,
  query,
  onQueryChange,
  searchInputRef,
  onOpenAddModal,
  onOpenSearch,
  onOpenOnboarding,
  onOpenNotifications,
  onOpenShortcuts,
  canInstallPWA,
  onInstallPWA,
  unreadAlertsCount,
  loading,
  children,
}: AppShellProps) {
  return (
    <div className="twenty-app-shell flex h-[100dvh] min-h-[100dvh] w-full overflow-hidden bg-zinc-50 dark:bg-[#09090b] text-zinc-900 dark:text-zinc-100 font-sans antialiased relative">
      <div className="grain-overlay" aria-hidden="true" />

      <TwentySidebar
        currentModule={currentModule}
        onNavigate={onNavigate}
        counts={counts}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={onToggleCollapse}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={onCloseMobileSidebar}
        onOpenSearch={onOpenSearch}
        onOpenOnboarding={onOpenOnboarding}
        onOpenAddModal={onOpenAddModal}
        canInstallPWA={canInstallPWA}
        onInstallPWA={onInstallPWA}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-zinc-50/60 dark:bg-[#09090b]">
        <TwentyTopBar
          currentModule={currentModule}
          onOpenMobileSidebar={onOpenMobileSidebar}
          view={view}
          onViewChange={onViewChange}
          query={query}
          onQueryChange={onQueryChange}
          searchInputRef={searchInputRef}
          onOpenAddModal={onOpenAddModal}
          onOpenNotifications={onOpenNotifications}
          onOpenShortcuts={onOpenShortcuts}
          unreadAlertsCount={unreadAlertsCount}
          loading={loading}
        />

        <main className="twenty-main flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>
      </div>
    </div>
  );
}

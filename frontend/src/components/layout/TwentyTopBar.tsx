import React from 'react';
import {
  Menu,
  Bell,
  Command,
  LayoutGrid,
  List,
  Search,
  Plus,
  Briefcase,
  Compass,
  Target,
  Radar,
  Zap,
  Inbox,
  Users,
  Share2,
  Scale,
  Sparkles,
  BarChart3,
  ShieldCheck,
  HelpCircle,
  FileText,
  Settings,
  Sun,
  Moon,
} from 'lucide-react';
import type { Module } from '../../App';
import { useI18n } from '../../lib/i18n';
import { useTheme } from '../../lib/theme';
import { isOfflineMode, exitLocalMode } from '../../lib/pocketbase';

export interface TwentyTopBarProps {
  currentModule: Module;
  onOpenMobileSidebar: () => void;
  // Pipeline-specific controls
  view?: 'board' | 'table';
  onViewChange?: (view: 'board' | 'table') => void;
  query?: string;
  onQueryChange?: (q: string) => void;
  searchInputRef?: React.RefObject<HTMLInputElement>;
  // Action triggers
  onOpenAddModal: () => void;
  onOpenNotifications: () => void;
  onOpenShortcuts: () => void;
  unreadAlertsCount: number;
  loading: boolean;
}

const moduleMeta: Record<
  Module,
  { labelKey: string; fallbackLabel: string; icon: React.ElementType }
> = {
  pipeline: { labelKey: 'nav.pipeline', fallbackLabel: 'Pipeline', icon: Briefcase },
  cockpit: { labelKey: 'nav.cockpit', fallbackLabel: 'Cockpit', icon: Compass },
  jobhunter: { labelKey: 'nav.jobhunter', fallbackLabel: 'Job Hunter', icon: Target },
  jobscout: { labelKey: 'nav.jobscout', fallbackLabel: 'Auto Job Scout', icon: Radar },
  applyflow: { labelKey: 'nav.applyflow', fallbackLabel: 'ApplyFlow', icon: Zap },
  inbox: { labelKey: 'nav.inbox', fallbackLabel: 'Recruitment Inbox', icon: Inbox },
  networking: { labelKey: 'nav.networking', fallbackLabel: 'Networking', icon: Users },
  linkedin: { labelKey: 'nav.linkedin', fallbackLabel: 'LinkedIn Assistant', icon: Share2 },
  offers: { labelKey: 'nav.offers', fallbackLabel: 'Offer & THP', icon: Scale },
  'ai-studio': { labelKey: 'nav.aistudio', fallbackLabel: 'Otomasi Karier', icon: Sparkles },
  analytics: { labelKey: 'nav.analytics', fallbackLabel: 'Funnel Analytics', icon: BarChart3 },
  users: { labelKey: 'nav.users', fallbackLabel: 'Users & Roles', icon: ShieldCheck },
  help: { labelKey: 'nav.help', fallbackLabel: 'Help & Docs', icon: HelpCircle },
  system: { labelKey: 'nav.system', fallbackLabel: 'System Pages', icon: FileText },
  settings: { labelKey: 'nav.settings', fallbackLabel: 'Settings', icon: Settings },
};

export const TwentyTopBar: React.FC<TwentyTopBarProps> = ({
  currentModule,
  onOpenMobileSidebar,
  view = 'board',
  onViewChange,
  query = '',
  onQueryChange,
  searchInputRef,
  onOpenAddModal,
  onOpenNotifications,
  onOpenShortcuts,
  unreadAlertsCount,
  loading,
}) => {
  const { t, locale, setLocale } = useI18n();
  const { isDark, toggleTheme } = useTheme();
  const meta = moduleMeta[currentModule] || moduleMeta.pipeline;
  const CurrentIcon = meta.icon;
  const moduleTitle = t(meta.labelKey) !== meta.labelKey ? t(meta.labelKey) : meta.fallbackLabel;

  return (
    <header className="twenty-topbar sticky top-0 z-30 h-[56px] bg-white/75 dark:bg-[#0c0c0f]/75 backdrop-blur-xl saturate-150 border-b border-zinc-200/75 dark:border-white/[0.08] shadow-[inset_0_-1px_0_rgba(0,0,0,0.03)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] px-4 sm:px-6 flex items-center justify-between gap-4 select-none">
      {/* Left side: Mobile menu toggle + View title + Breadcrumbs */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenMobileSidebar}
          className="md:hidden p-1.5 rounded-md text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 active:scale-[0.95] transition-all"
          aria-label={locale === 'id' ? 'Buka menu navigasi' : 'Open navigation menu'}
        >
          <Menu size={18} />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 flex items-center justify-center flex-shrink-0 border border-zinc-200/60 dark:border-white/[0.06]">
            <CurrentIcon size={14} />
          </div>
          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight truncate">
            {moduleTitle}
          </span>
        </div>

        {/* In Pipeline: View Mode Switcher (Board vs Table) in Arc UI style */}
        {currentModule === 'pipeline' && onViewChange && (
          <div className="hidden sm:inline-flex arc-pill-group ml-2">
            <button
              onClick={() => onViewChange('board')}
              className={`arc-pill-button ${view === 'board' ? 'active' : ''}`}
              title={t('topbar.viewBoard')}
            >
              <LayoutGrid size={12} />
              <span>{t('topbar.viewBoard')}</span>
            </button>
            <button
              onClick={() => onViewChange('table')}
              className={`arc-pill-button ${view === 'table' ? 'active' : ''}`}
              title={t('topbar.viewTable')}
            >
              <List size={12} />
              <span>{t('topbar.viewTable')}</span>
            </button>
          </div>
        )}

        {/* Pipeline Search input with Bencho keycap hint */}
        {currentModule === 'pipeline' && onQueryChange && (
          <div className="hidden md:flex items-center relative ml-1">
            <Search size={13} className="absolute left-2.5 text-zinc-400 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              placeholder={locale === 'id' ? 'Cari lowongan atau perusahaan...' : 'Search jobs or companies...'}
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              className="w-48 lg:w-60 pl-8 pr-7 py-1 text-xs bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-700/70 rounded-md text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-1 focus:ring-zinc-400 dark:focus:ring-zinc-600 transition-all font-sans"
            />
            <span className="absolute right-2 pointer-events-none">
              <span className="bencho-kbd">/</span>
            </span>
          </div>
        )}
      </div>

      {/* Right side: Sync state, Theme switch, Notifications, Shortcuts, Language, and + New button */}
      <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
        {/* Bencho live status ping indicator (interactive Cloud login shortcut in Local Mode) */}
        {isOfflineMode() && !loading ? (
          <button
            type="button"
            onClick={exitLocalMode}
            className="hidden lg:flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono text-amber-700 dark:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/25 whitespace-nowrap transition-colors cursor-pointer"
            title={locale === 'id' ? 'Keluar Mode Lokal untuk masuk akun Cloud' : 'Exit Local Mode to sign in to Cloud'}
          >
            <span className="bencho-live-dot">
              <span className="core bg-amber-500" />
            </span>
            <span className="tracking-tight">
              {locale === 'id' ? 'Mode Lokal · Masuk Cloud' : 'Local Mode · Sign In'}
            </span>
          </button>
        ) : (
          <div
            className="hidden lg:flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono text-zinc-500 dark:text-zinc-400 bg-zinc-100/70 dark:bg-zinc-800/60 border border-zinc-200/60 dark:border-zinc-700/50 whitespace-nowrap"
            title={loading ? t('nav.syncing') : t('nav.syncReady')}
          >
            <span className="bencho-live-dot">
              {loading ? (
                <span className="core bg-amber-500 animate-pulse" />
              ) : (
                <>
                  <span className="ping bg-emerald-400" />
                  <span className="core bg-emerald-500" />
                </>
              )}
            </span>
            <span className="tracking-tight">{loading ? 'Syncing...' : 'Live PB'}</span>
          </div>
        )}

        {/* Arc UI Bilingual Switcher (ID / EN) */}
        <div className="hidden sm:inline-flex arc-pill-group text-[10px] font-semibold">
          <button
            type="button"
            onClick={() => setLocale('id')}
            className={`arc-pill-button px-2 py-0.5 ${locale === 'id' ? 'active' : ''}`}
          >
            ID
          </button>
          <button
            type="button"
            onClick={() => setLocale('en')}
            className={`arc-pill-button px-2 py-0.5 ${locale === 'en' ? 'active' : ''}`}
          >
            EN
          </button>
        </div>

        {/* HorizonX / Arc UI Theme Switcher (Dark / Light) */}
        <button
          type="button"
          onClick={toggleTheme}
          className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 active:scale-[0.95] transition-all border border-transparent hover:border-zinc-200/60 dark:hover:border-zinc-700/60"
          title={isDark ? t('topbar.themeLight') : t('topbar.themeDark')}
          aria-label="Toggle theme mode"
        >
          {isDark ? (
            <Sun size={15} className="text-amber-400 transition-transform duration-200" />
          ) : (
            <Moon size={15} className="text-zinc-600 transition-transform duration-200" />
          )}
        </button>

        {/* Notifications Bell */}
        <button
          onClick={onOpenNotifications}
          className="relative p-1.5 rounded-md text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 active:scale-[0.95] transition-all"
          title={t('nav.notifications')}
          aria-label={t('nav.notifications')}
        >
          <Bell size={16} />
          {unreadAlertsCount > 0 && (
            <span className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-rose-500 text-white font-mono text-[9px] font-bold flex items-center justify-center border-2 border-white dark:border-zinc-900 tabular-nums">
              {unreadAlertsCount > 9 ? '9+' : unreadAlertsCount}
            </span>
          )}
        </button>

        {/* Keyboard Shortcuts Trigger with Bencho keycap */}
        <button
          onClick={onOpenShortcuts}
          className="hidden sm:flex items-center gap-1 p-1.5 rounded-md text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 active:scale-[0.95] transition-all"
          title={`${t('topbar.shortcutsTitle')} (?)`}
          aria-label={t('topbar.shortcutsTitle')}
        >
          <Command size={14} />
          <span className="bencho-kbd hidden xl:inline-flex">?</span>
        </button>

        {/* Primary Action Button: + New Opportunity */}
        <button
          onClick={onOpenAddModal}
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-100 dark:text-zinc-950 rounded-md text-xs font-semibold shadow-2xs active:scale-[0.975] transition-all whitespace-nowrap flex-shrink-0"
          title={`${t('topbar.newOpportunity')} (N)`}
        >
          <Plus size={14} />
          <span className="hidden sm:inline">{t('topbar.newOpportunity')}</span>
          <span className="sm:hidden">{t('topbar.newShort')}</span>
          <span className="bencho-kbd hidden 2xl:inline-flex bg-zinc-800 text-zinc-300 dark:bg-zinc-200 dark:text-zinc-700 border-zinc-700 dark:border-zinc-300">
            N
          </span>
        </button>
      </div>
    </header>
  );
};

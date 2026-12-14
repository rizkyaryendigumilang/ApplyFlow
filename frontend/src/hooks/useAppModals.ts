import { useCallback, useEffect, useRef, useState } from 'react';
import type { Application } from '../lib/pb-types';
import type { Module } from '../lib/navigation';
import { getActiveUserId } from '../lib/pocketbase';
import { readScopedJson } from '../lib/storage-scope';

const VALID_MODULES: Module[] = [
  'cockpit',
  'pipeline',
  'jobhunter',
  'jobscout',
  'applyflow',
  'inbox',
  'networking',
  'linkedin',
  'offers',
  'ai-studio',
  'analytics',
  'users',
  'help',
  'system',
  'settings',
];

function getInitialModule(): Module {
  const parsed = readScopedJson<{ defaultLandingModule?: string }>(
    'junction_crm_preferences',
    {},
    undefined,
    getActiveUserId()
  );
  if (parsed.defaultLandingModule && VALID_MODULES.includes(parsed.defaultLandingModule as Module)) {
    return parsed.defaultLandingModule as Module;
  }
  return 'cockpit';
}

export interface PromotedLeadPayload {
  title: string;
  company: string;
  rawJd: string;
  url?: string;
  source?: string;
}

export interface EvaluatorPrefillPayload {
  title: string;
  company: string;
  url?: string;
  workMode?: 'Remote' | 'Hybrid' | 'On-site';
  rawJd?: string;
}

interface ParsedUrlEntry {
  initialModule: Module | null;
  clipPrefill: EvaluatorPrefillPayload | null;
  consumedKeys: string[];
}

function parseEntryUrlParams(): ParsedUrlEntry {
  if (typeof window === 'undefined') {
    return { initialModule: null, clipPrefill: null, consumedKeys: [] };
  }
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('clip') === 'true') {
      const title = params.get('title') || '';
      const company = params.get('company') || '';
      const location = params.get('location') || '';
      const url = params.get('url') || '';
      const source = params.get('source') || '';
      const rawJd =
        params.get('jd') ||
        [title, company, location ? `Lokasi: ${location}` : '', url ? `Sumber: ${url}` : '']
          .filter(Boolean)
          .join('\n');
      const modeHint = `${location} ${rawJd}`.toLowerCase();
      const workMode: 'Remote' | 'Hybrid' | 'On-site' = modeHint.includes('remote')
        ? 'Remote'
        : modeHint.includes('hybrid')
        ? 'Hybrid'
        : 'On-site';
      return {
        initialModule: 'jobhunter',
        clipPrefill: {
          title: title || 'Lowongan Web Clipper',
          company: company || source || 'Perusahaan Eksternal',
          url,
          workMode,
          rawJd,
        },
        consumedKeys: ['clip', 'title', 'company', 'location', 'url', 'source', 'jd'],
      };
    }

    const modParam = params.get('module');
    if (modParam && VALID_MODULES.includes(modParam as Module)) {
      return {
        initialModule: modParam as Module,
        clipPrefill: null,
        consumedKeys: ['module'],
      };
    }
  } catch {
    // Ignore malformed query strings
  }
  return { initialModule: null, clipPrefill: null, consumedKeys: [] };
}

export function useAppModals() {
  const entryRef = useRef<ParsedUrlEntry | null>(null);
  if (entryRef.current === null) {
    entryRef.current = parseEntryUrlParams();
  }

  const [module, setModule] = useState<Module>(
    () => entryRef.current?.initialModule ?? getInitialModule()
  );
  const [view, setView] = useState<'board' | 'table'>('board');
  const [query, setQuery] = useState('');
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [followUpApp, setFollowUpApp] = useState<Application | null>(null);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [isAtsResumeOpen, setIsAtsResumeOpen] = useState(false);
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [starCoachParams, setStarCoachParams] = useState<{ company: string; position: string } | null>(
    null
  );
  const [promotedLead, setPromotedLead] = useState<PromotedLeadPayload | null>(null);
  const [evaluatorPrefill, setEvaluatorPrefill] = useState<EvaluatorPrefillPayload | null>(
    () => entryRef.current?.clipPrefill ?? null
  );
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const consumed = entryRef.current?.consumedKeys;
    if (!consumed || consumed.length === 0 || typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      for (const key of consumed) url.searchParams.delete(key);
      const next = `${url.pathname}${url.searchParams.toString() ? `?${url.searchParams.toString()}` : ''}${url.hash}`;
      window.history.replaceState({}, '', next);
    } catch {
      // Ignore history mutation errors
    }
  }, []);

  const [isOnboardingOpen, setIsOnboardingOpen] = useState(() => {
    return !readScopedJson<boolean>('junction_onboarding_completed', false, undefined, getActiveUserId());
  });

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('twenty_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const toggleSidebarCollapse = useCallback(() => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('twenty_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  }, []);

  const navigateTo = useCallback((mod: Module) => {
    setModule(mod);
    setIsMobileSidebarOpen(false);
  }, []);

  const openDrawer = useCallback((app: Application) => {
    setDrawerId(app.id);
  }, []);

  const closeDrawer = useCallback(() => {
    setDrawerId(null);
  }, []);

  // Global keyboard shortcuts (Ctrl+K, N, Esc, /, ?)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInputActive =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsGlobalSearchOpen((prev) => !prev);
        return;
      }

      if (e.key === 'Escape') {
        setIsGlobalSearchOpen(false);
        setIsShortcutsOpen(false);
        setShowAdd(false);
        setDrawerId(null);
        setFollowUpApp(null);
        setStarCoachParams(null);
        setIsOnboardingOpen(false);
        setIsNotificationOpen(false);
        setIsAtsResumeOpen(false);
        return;
      }

      if (isInputActive) return;

      if (e.key.toLowerCase() === 'n' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setShowAdd(true);
        return;
      }

      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        if (searchInputRef.current) {
          searchInputRef.current.focus();
        } else {
          setIsGlobalSearchOpen(true);
        }
        return;
      }

      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setIsShortcutsOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return {
    module,
    navigateTo,
    view,
    setView,
    query,
    setQuery,
    drawerId,
    openDrawer,
    closeDrawer,
    showAdd,
    setShowAdd,
    followUpApp,
    setFollowUpApp,
    isNotificationOpen,
    setIsNotificationOpen,
    isAtsResumeOpen,
    setIsAtsResumeOpen,
    isGlobalSearchOpen,
    setIsGlobalSearchOpen,
    isShortcutsOpen,
    setIsShortcutsOpen,
    isOnboardingOpen,
    setIsOnboardingOpen,
    isSidebarCollapsed,
    toggleSidebarCollapse,
    isMobileSidebarOpen,
    setIsMobileSidebarOpen,
    starCoachParams,
    setStarCoachParams,
    promotedLead,
    setPromotedLead,
    evaluatorPrefill,
    setEvaluatorPrefill,
    searchInputRef,
  };
}

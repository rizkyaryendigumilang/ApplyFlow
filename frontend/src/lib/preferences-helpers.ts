import type { Module } from './navigation.ts';

export interface CRMPreferences {
  locale: 'id' | 'en';
  defaultLandingModule: Extract<
    Module,
    'pipeline' | 'jobhunter' | 'jobscout' | 'applyflow' | 'inbox'
  >;
  currency: 'IDR' | 'USD' | 'SGD' | 'EUR';
  salaryPeriod: 'monthly' | 'annual';
  ghostingThresholdDays: number;
  tableDensity: 'comfortable' | 'compact';
  autoSyncInbox: boolean;
  inboxSyncIntervalMinutes: number;
  telegramEnabled: boolean;
  telegramChatId: string;
  telegramBotConfigured?: boolean;
  notifyDailyMorningBriefing: boolean;
  notifyOnInterview: boolean;
  notifyOnStatusChange: boolean;
  notifyOnGhostingWarning: boolean;
  notifyOnHighFitLead: boolean;
  notifyOnEmailAlerts: boolean;
  notifyBrowserPush: boolean;
  interviewReminderHours: number;
  autoExtractSkills: boolean;
  autoPromoteThreshold: number;
}

export const DEFAULT_PREFERENCES: CRMPreferences = {
  locale: 'id',
  defaultLandingModule: 'pipeline',
  currency: 'IDR',
  salaryPeriod: 'monthly',
  ghostingThresholdDays: 14,
  tableDensity: 'comfortable',
  autoSyncInbox: true,
  inboxSyncIntervalMinutes: 15,
  telegramEnabled: false,
  telegramChatId: '',
  telegramBotConfigured: false,
  notifyDailyMorningBriefing: true,
  notifyOnInterview: true,
  notifyOnStatusChange: true,
  notifyOnGhostingWarning: true,
  notifyOnHighFitLead: true,
  notifyOnEmailAlerts: true,
  notifyBrowserPush: false,
  interviewReminderHours: 24,
  autoExtractSkills: true,
  autoPromoteThreshold: 80,
};

/**
 * Strips any legacy plaintext secrets before reading/writing localStorage (Zero-Token Leakage).
 */
export function sanitizePreferencesForStorage(raw: Record<string, unknown>): CRMPreferences {
  const { telegramBotToken: _stripped, ...rest } = raw;
  return { ...DEFAULT_PREFERENCES, ...rest } as CRMPreferences;
}

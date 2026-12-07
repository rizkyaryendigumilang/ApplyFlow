import type { User } from 'lucide-react';

export type SettingsSection =
  | 'account'
  | 'preferences'
  | 'appearance'
  | 'ai-hunter'
  | 'integrations'
  | 'data'
  | 'security'
  | 'about';

export interface SectionItem {
  id: SettingsSection;
  label: string;
  group: 'General' | 'Intelligence & Sync' | 'System';
  icon: typeof User;
  keywords: string[];
}

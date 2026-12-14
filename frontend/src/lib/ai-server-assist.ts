import { isOfflineMode, pb } from './pocketbase';

export interface BackendCapabilities {
  telegramEnabled: boolean;
  gmailOAuthEnabled: boolean;
  llmEnabled: boolean;
  llmModel: string;
}

export type AiAssistTask = 'analyze_job' | 'draft_cover_letter' | 'star_coach';

export interface AiAssistResponse<T = Record<string, unknown>> {
  provider: 'llm' | 'deterministic-fallback';
  model: string;
  llmConfigured: boolean;
  result: T;
}

export interface LiveScoutVacancy {
  id: string;
  title: string;
  company: string;
  location: string;
  workMode: 'Remote' | 'Hybrid' | 'On-site';
  platform: string;
  url: string;
  skills: string[];
  description: string;
  postedDate: string;
}

export async function fetchBackendCapabilities(): Promise<BackendCapabilities> {
  if (isOfflineMode()) {
    return {
      telegramEnabled: false,
      gmailOAuthEnabled: false,
      llmEnabled: false,
      llmModel: 'local-rules-v1',
    };
  }
  try {
    const res = await pb.send('/api/junction/auth/capabilities', {
      method: 'GET',
      requestKey: null,
    });
    return {
      telegramEnabled: Boolean(res?.telegramEnabled),
      gmailOAuthEnabled: Boolean(res?.gmailOAuthEnabled),
      llmEnabled: Boolean(res?.llmEnabled),
      llmModel: typeof res?.llmModel === 'string' && res.llmModel ? res.llmModel : 'gpt-4o-mini',
    };
  } catch {
    return {
      telegramEnabled: false,
      gmailOAuthEnabled: false,
      llmEnabled: false,
      llmModel: 'local-rules-v1',
    };
  }
}

export async function runAiServerAssist<T = Record<string, unknown>>(
  task: AiAssistTask,
  input: Record<string, unknown>,
  useLlm = true
): Promise<AiAssistResponse<T>> {
  if (isOfflineMode() || !pb.authStore.isValid) {
    throw new Error('Analisis AI Server memerlukan login akun Cloud PocketBase.');
  }
  const res = (await pb.send('/api/junction/ai/assist', {
    method: 'POST',
    body: { task, input, useLlm },
    requestKey: null,
  })) as AiAssistResponse<T>;
  return res;
}

export async function fetchLiveScoutFeeds(params: {
  presetIds?: string[];
  customFeedUrl?: string;
  query?: string;
  limit?: number;
}): Promise<{
  vacancies: LiveScoutVacancy[];
  fetchedSources: Array<{ name: string; count: number }>;
  errors: Array<{ source: string; message: string }>;
}> {
  if (isOfflineMode() || !pb.authStore.isValid) {
    throw new Error('Mengambil feed lowongan langsung memerlukan login akun Cloud PocketBase.');
  }
  return (await pb.send('/api/junction/scout/fetch-feeds', {
    method: 'POST',
    body: {
      presetIds: params.presetIds || ['remotive'],
      customFeedUrl: params.customFeedUrl || '',
      query: params.query || '',
      limit: params.limit || 15,
    },
    requestKey: null,
  })) as {
    vacancies: LiveScoutVacancy[];
    fetchedSources: Array<{ name: string; count: number }>;
    errors: Array<{ source: string; message: string }>;
  };
}

export async function fetchOrRotateCalendarToken(
  action: 'get' | 'revoke' = 'get',
  rotate = false
): Promise<{ configured: boolean; token: string; feedUrl: string }> {
  if (isOfflineMode() || !pb.authStore.isValid) {
    throw new Error('WebCal Feed live hanya tersedia saat login Cloud.');
  }
  return (await pb.send('/api/junction/calendar/token', {
    method: 'POST',
    body: {
      action,
      rotate,
      pbBaseUrl: pb.baseUrl,
    },
    requestKey: null,
  })) as { configured: boolean; token: string; feedUrl: string };
}

export type AuthUrlAction =
  | { type: 'verify'; token: string }
  | { type: 'reset'; token: string }
  | { type: 'gmail_oauth'; status: 'success' | 'error'; email?: string; message?: string }
  | { type: 'oauth_callback'; code?: string; state?: string; error?: string; url: string }
  | { type: 'legal'; page: 'privacy' | 'terms' | 'help' };

function decodeSafe(val: string): string {
  try {
    return decodeURIComponent(val);
  } catch {
    return val;
  }
}

export function parseAuthUrlAction(href: string): AuthUrlAction | null {
  if (!href) return null;
  let parsed: URL;
  try {
    parsed = new URL(href, 'http://localhost');
  } catch {
    return null;
  }

  // Handle Capacitor custom deep links: com.applyflow.app://<host><pathname>?...
  const rawLower = href.toLowerCase();
  const isCustomScheme = !rawLower.startsWith('http://') && !rawLower.startsWith('https://');
  if (isCustomScheme) {
    const schemeTarget = `${parsed.hostname}${parsed.pathname}`.replace(/^\/+/, '').toLowerCase();
    if (schemeTarget === 'gmail-callback') {
      const status = parsed.searchParams.get('status') === 'success' ? 'success' : 'error';
      return {
        type: 'gmail_oauth',
        status,
        email: parsed.searchParams.get('email') || '',
        message: parsed.searchParams.get('message') || '',
      };
    }
    if (schemeTarget === 'auth-callback') {
      return {
        type: 'oauth_callback',
        code: parsed.searchParams.get('code') || undefined,
        state: parsed.searchParams.get('state') || undefined,
        error: parsed.searchParams.get('error') || undefined,
        url: href,
      };
    }
    if (schemeTarget === 'verify') {
      const tok = parsed.searchParams.get('token') || parsed.searchParams.get('verify') || '';
      if (tok) return { type: 'verify', token: tok };
    }
    if (schemeTarget === 'reset') {
      const tok = parsed.searchParams.get('token') || parsed.searchParams.get('reset') || '';
      if (tok) return { type: 'reset', token: tok };
    }
  }

  const verifyQuery =
    parsed.searchParams.get('verify') || parsed.searchParams.get('verification_token');
  if (verifyQuery && verifyQuery.trim()) {
    return { type: 'verify', token: verifyQuery.trim() };
  }

  const resetQuery =
    parsed.searchParams.get('reset') || parsed.searchParams.get('reset_token');
  if (resetQuery && resetQuery.trim()) {
    return { type: 'reset', token: resetQuery.trim() };
  }

  const rawHash = parsed.hash || '';
  const verifyHashMatch = rawHash.match(/(?:^|#|\/)(?:auth\/)?confirm-verification\/([^/?#\s]+)/i);
  if (verifyHashMatch?.[1]) {
    return { type: 'verify', token: decodeSafe(verifyHashMatch[1].trim()) };
  }

  const resetHashMatch = rawHash.match(/(?:^|#|\/)(?:auth\/)?confirm-password-reset\/([^/?#\s]+)/i);
  if (resetHashMatch?.[1]) {
    return { type: 'reset', token: decodeSafe(resetHashMatch[1].trim()) };
  }

  const legalMatch = rawHash.match(/^#\/(privacy|terms|help)(?:$|\?|\/)/i);
  if (legalMatch?.[1]) {
    return { type: 'legal', page: legalMatch[1].toLowerCase() as 'privacy' | 'terms' | 'help' };
  }

  return null;
}

export function buildCleanUrlWithoutAuthParams(href: string): string {
  try {
    const parsed = new URL(href, 'http://localhost');
    parsed.searchParams.delete('verify');
    parsed.searchParams.delete('verification_token');
    parsed.searchParams.delete('reset');
    parsed.searchParams.delete('reset_token');
    if (/(?:confirm-verification|confirm-password-reset)/i.test(parsed.hash)) {
      parsed.hash = '';
    }
    return parsed.toString();
  } catch {
    return href;
  }
}

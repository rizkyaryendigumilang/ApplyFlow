import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { computeTelegramWidgetHash } from '../telegram-widget-verify.ts';
import {
  ApplyFlowAuthStore,
  AUTH_LOCAL_KEY,
  AUTH_SESSION_KEY,
} from '../pocketbase.ts';
import {
  scopedStorageKey,
  clearUserAndLegacyCache,
  clearScopedCache,
} from '../storage-scope.ts';
import {
  parseAuthUrlAction,
  buildCleanUrlWithoutAuthParams,
} from '../auth-url.ts';
import {
  buildJobstreetSearchUrl,
  buildCustomPlatformSearchUrl,
} from '../job-scout-engine.ts';
import { evaluateJobFit } from '../job-hunter.ts';
import {
  getEffectiveMaxSalary,
  getEffectiveMonthlySalary,
  salary,
} from '../utils.ts';
import { parseBulkJobSections } from '../ai-agent-studio.ts';
import type { Application, CandidateProfile } from '../pb-types.ts';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe('Auth, Session, Storage Scope, URL & Telegram Crypto Hardening', () => {
  it('matches Node native crypto SHA-256 + HMAC-SHA256 for Telegram Login Widget raw key spec', () => {
    const botToken = '7123456789:AAH_test_bot_token_for_utf8_and_binary_bytes';
    const payload = {
      id: 987654321,
      first_name: 'Rizky',
      username: 'rizky_dev',
      auth_date: 1733640000,
      hash: 'ignored_by_builder',
    };
    const dataCheck = [
      `auth_date=${payload.auth_date}`,
      `first_name=${payload.first_name}`,
      `id=${payload.id}`,
      `username=${payload.username}`,
    ].join('\n');

    const secretKey = crypto.createHash('sha256').update(botToken, 'utf8').digest();
    const nativeHash = crypto.createHmac('sha256', secretKey).update(dataCheck, 'utf8').digest('hex');

    assert.equal(computeTelegramWidgetHash(payload, botToken), nativeHash);
  });

  it('keeps non-remembered sessions strictly in sessionStorage without cross-tab wiping', () => {
    const sharedLocal = createMemoryStorage();
    const tab1Session = createMemoryStorage();
    const tab2Session = createMemoryStorage();

    const storeTab1 = new ApplyFlowAuthStore(sharedLocal, tab1Session);
    storeTab1.setPersistencePreference('session');
    storeTab1.save('jwt-tab-1', { id: 'user1', email: 'u1@example.com' });

    assert.equal(sharedLocal.getItem(AUTH_LOCAL_KEY), null, 'session mode must not write JWT to localStorage');
    assert.ok(tab1Session.getItem(AUTH_SESSION_KEY)?.includes('jwt-tab-1'));

    // Opening a second tab must not corrupt tab 1 session or shared localStorage
    const storeTab2 = new ApplyFlowAuthStore(sharedLocal, tab2Session);
    assert.equal(storeTab2.isValid, false);
    assert.ok(tab1Session.getItem(AUTH_SESSION_KEY)?.includes('jwt-tab-1'));

    // Remembered sessions persist in localStorage and are visible across tabs
    storeTab1.setPersistencePreference('local');
    storeTab1.save('jwt-persistent', { id: 'user1', email: 'u1@example.com' });
    assert.equal(tab1Session.getItem(AUTH_SESSION_KEY), null);
    assert.ok(sharedLocal.getItem(AUTH_LOCAL_KEY)?.includes('jwt-persistent'));

    const storeTab2AfterRemember = new ApplyFlowAuthStore(sharedLocal, tab2Session);
    assert.equal(storeTab2AfterRemember.token, 'jwt-persistent');
  });

  it('namespaces user caches separately from ::guest Mode Lokal and wipes user caches on Cloud logout', () => {
    const store = createMemoryStorage();
    const guestAppsKey = scopedStorageKey('career_crm_mock_applications', null);
    const user1AppsKey = scopedStorageKey('career_crm_mock_applications', 'usr123');
    const user2AppsKey = scopedStorageKey('career_crm_mock_applications', 'usr999');

    assert.notEqual(guestAppsKey, user1AppsKey);
    assert.notEqual(user1AppsKey, user2AppsKey);

    store.setItem(guestAppsKey, JSON.stringify([{ id: 'guest-app' }]));
    store.setItem(user1AppsKey, JSON.stringify([{ id: 'u1-app' }]));
    store.setItem('junction_auto_backup_latest', JSON.stringify({ secret: 'legacy' }));

    clearUserAndLegacyCache('usr123', store);

    assert.equal(store.getItem(user1AppsKey), null, 'user1 scoped data must be wiped on Cloud logout');
    assert.equal(store.getItem('junction_auto_backup_latest'), null, 'legacy global keys must be wiped');
    assert.ok(store.getItem(guestAppsKey)?.includes('guest-app'), 'Mode Lokal ::guest workspace stays intact');

    clearScopedCache('guest', store);
    assert.equal(store.getItem(guestAppsKey), null, 'explicit local cache clear removes ::guest data');
  });

  it('parses verification, reset, legal hashes, and Capacitor callback deep links cleanly', () => {
    assert.deepEqual(
      parseAuthUrlAction('https://43.156.236.102/applyflow/?verify=tok_abc123'),
      { type: 'verify', token: 'tok_abc123' }
    );
    assert.deepEqual(
      parseAuthUrlAction('https://43.156.236.102/applyflow/#/_/#/auth/confirm-password-reset/rst_xyz'),
      { type: 'reset', token: 'rst_xyz' }
    );
    assert.deepEqual(
      parseAuthUrlAction('https://43.156.236.102/applyflow/#/privacy'),
      { type: 'legal', page: 'privacy' }
    );
    assert.deepEqual(
      parseAuthUrlAction('com.applyflow.app://gmail-callback?status=success&email=me%40gmail.com'),
      { type: 'gmail_oauth', status: 'success', email: 'me@gmail.com', message: '' }
    );
    assert.equal(
      buildCleanUrlWithoutAuthParams('https://43.156.236.102/applyflow/?verify=secret&foo=1#/confirm-verification/secret'),
      'https://43.156.236.102/applyflow/?foo=1'
    );
  });

  it('handles empty job search queries and zero matched skills without malformed strings', () => {
    assert.equal(
      buildJobstreetSearchUrl('', 'Jakarta'),
      'https://id.jobstreet.com/id/jobs/in-jakarta'
    );
    assert.equal(
      buildCustomPlatformSearchUrl(
        { id: 'custom-test', name: 'Custom', urlTemplate: 'https://example.com/jobs', isCustom: true },
        '',
        'Jakarta'
      ),
      'https://example.com/jobs?location=Jakarta'
    );

    const profile: CandidateProfile = {
      name: 'Tester',
      targetRoles: ['Backend Engineer'],
      skills: ['Rust'],
      yearsExperience: 3,
      preferredModes: ['Remote'],
      minSalary: 10000000,
      location: 'Jakarta',
      dealbreakers: [],
    };
    const res = evaluateJobFit(
      'Managing offline brand events and copywriting.',
      'Marketing Specialist',
      'PT Contoh',
      profile
    );
    assert.equal(res.evaluation.strengths.length, 0);
    assert.equal(res.evaluation.suggestedAngle.includes('experience in  and'), false);
    assert.ok(res.evaluation.suggestedAngle.includes('technical foundations'));
  });

  it('computes salary summaries cleanly when only salaryMin is provided', () => {
    const minOnlyApp = {
      id: 'app-min',
      company: 'Acme',
      position: 'Engineer',
      status: 'Wishlist',
      mode: 'Remote',
      type: 'Full-time',
      appliedDate: '2026-12-08',
      pay: '',
      salaryPeriod: 'monthly',
      salaryMin: 18000000,
      salaryMax: 0,
      cvUsed: '',
      cvMatch: 80,
      link: '',
      location: 'Jakarta',
      notes: '',
      lastUpdate: '2026-12-08',
    } satisfies Application;

    assert.equal(getEffectiveMaxSalary(minOnlyApp), 18000000);
    assert.equal(getEffectiveMonthlySalary(minOnlyApp), 18000000);
    assert.ok(salary(minOnlyApp).includes('18.000.000'));
    assert.equal(
      getEffectiveMonthlySalary({ salaryMin: 120000000, salaryMax: 0, salaryPeriod: 'annual' }),
      10000000
    );
  });

  it('parses bulk job sections cleanly after --- delimiters without losing section headers', () => {
    const bulk = [
      '# Senior Backend Engineer (Go & PostgreSQL) @ FinTech Nusantara\nMembangun layanan Go dan PostgreSQL.',
      '# Full-Stack TypeScript Engineer @ SaaS Produktivitas\nMengembangkan web app dengan React Remote.',
      '# Site Reliability Engineer @ Cloud Platform ID\nMengelola cluster Kubernetes dan CI/CD.',
    ].join('\n\n---\n\n');

    const parsed = parseBulkJobSections(bulk);
    assert.equal(parsed.length, 3);
    assert.equal(parsed[0].title, 'Senior Backend Engineer (Go & PostgreSQL)');
    assert.equal(parsed[0].company, 'FinTech Nusantara');
    assert.equal(parsed[1].title, 'Full-Stack TypeScript Engineer');
    assert.equal(parsed[1].company, 'SaaS Produktivitas');
    assert.equal(parsed[1].workMode, 'Remote');
    assert.equal(parsed[2].title, 'Site Reliability Engineer');
    assert.equal(parsed[2].company, 'Cloud Platform ID');
  });
});

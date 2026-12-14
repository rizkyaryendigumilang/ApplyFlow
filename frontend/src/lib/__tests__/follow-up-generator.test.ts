import test from 'node:test';
import assert from 'node:assert/strict';
import { createMailtoLink, generateFollowUp } from '../follow-up-generator.ts';
import type { Application } from '../pb-types.ts';

const sampleApp: Application = {
  id: 'app-1',
  company: 'PT Karya Digital',
  position: 'Product Engineer',
  location: 'Jakarta',
  type: 'In-house',
  mode: 'Hybrid',
  salaryMin: 18000000,
  salaryMax: 24000000,
  salaryPeriod: 'monthly',
  status: 'Interview',
  sentAt: '2026-12-01',
  cvVersion: 'CV-Product-v2',
  contactName: 'Ibu Sari',
};

test('generateFollowUp produces localized email subject, body, and tips', () => {
  const idRes = generateFollowUp({
    application: sampleApp,
    channel: 'email',
    language: 'id',
    tone: 'polite_inquiry',
    interviewRound: 'User Interview',
    daysSinceLastActivity: 6,
  });
  assert.match(idRes.subject, /Product Engineer/);
  assert.match(idRes.body, /Ibu Sari/);
  assert.match(idRes.body, /6 hari/);
  assert.ok(idRes.tips.length > 0);

  const enLinkedin = generateFollowUp({
    application: sampleApp,
    channel: 'linkedin',
    language: 'en',
    tone: 'value_add',
  });
  assert.equal(enLinkedin.subject, '');
  assert.match(enLinkedin.body, /PT Karya Digital/);
});

test('createMailtoLink strips CR/LF and query delimiters from recipient', () => {
  const uri = createMailtoLink('hr@company.com\r\n?bcc=evil', 'Follow Up', 'Hello Team');
  assert.ok(uri.startsWith('mailto:hr@company.combcc=evil?subject='));
  assert.equal(uri.includes('\r'), false);
  assert.equal(uri.includes('\n'), false);
});

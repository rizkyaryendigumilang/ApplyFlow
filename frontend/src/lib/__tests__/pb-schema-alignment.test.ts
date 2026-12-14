import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const schema = JSON.parse(fs.readFileSync(path.join(rootDir, 'pocketbase/pb_schema.json'), 'utf8'));
const hooksSource = [
  fs.readFileSync(path.join(rootDir, 'pocketbase/pb_hooks/main.pb.js'), 'utf8'),
  fs.readFileSync(path.join(rootDir, 'pocketbase/pb_hooks/lib/runtime.js'), 'utf8'),
  fs.readFileSync(path.join(rootDir, 'pocketbase/pb_hooks/lib/helpers.js'), 'utf8'),
].join('\n');

function findCollection(name: string) {
  return schema.find((c: { name: string }) => c.name === name);
}

describe('PocketBase schema & hook hardening invariants', () => {
  it('enforces cross-tenant relation ownership rules on optional links', () => {
    const expectedSubrules: Record<string, string> = {
      applications: 'leadSource.owner = @request.auth.id',
      job_leads: 'promotedApplication.owner = @request.auth.id',
      recruitment_notifications: 'matchedApplication.owner = @request.auth.id',
      offers: 'application.owner = @request.auth.id',
      professional_contacts: 'associatedApplication.owner = @request.auth.id',
    };
    for (const [name, expr] of Object.entries(expectedSubrules)) {
      const col = findCollection(name);
      assert.ok(col, `Collection ${name} exists`);
      assert.ok(String(col.createRule).includes(expr), `${name}.createRule checks ${expr}`);
      assert.ok(String(col.updateRule).includes(expr), `${name}.updateRule checks ${expr}`);
    }
  });

  it('aligns offers, interviews, notifications, users, and scraped_jobs fields', () => {
    const offers = findCollection('offers');
    const offerApp = offers.schema.find((f: { name: string }) => f.name === 'application');
    const placement = offers.schema.find((f: { name: string }) => f.name === 'placementType');
    const workMode = offers.schema.find((f: { name: string }) => f.name === 'workMode');
    assert.equal(offerApp.required, false);
    assert.ok(placement.options.values.includes('In-house'));
    assert.ok(placement.options.values.includes('Vendor / Outsource'));
    assert.ok(workMode.options.values.includes('Hybrid'));
    assert.ok(workMode.options.values.includes('On-site'));

    const interviews = findCollection('interviews');
    const meetingLink = interviews.schema.find((f: { name: string }) => f.name === 'meetingLink');
    assert.equal(meetingLink.type, 'url');

    const notifs = findCollection('recruitment_notifications');
    assert.ok(notifs.schema.some((f: { name: string }) => f.name === 'isRead'));
    assert.ok(notifs.schema.some((f: { name: string }) => f.name === 'readAt'));

    const users = findCollection('users');
    assert.ok(users.schema.some((f: { name: string }) => f.name === 'crmPreferences'));
    assert.ok(users.schema.some((f: { name: string }) => f.name === 'customPlatforms'));

    const scrapedJobs = findCollection('scraped_jobs');
    assert.ok(scrapedJobs, 'scraped_jobs collection exists');
    assert.ok(String(scrapedJobs.listRule).includes('owner = @request.auth.id'));

    const teamMembers = findCollection('team_members');
    assert.ok(teamMembers, 'team_members collection exists');
    assert.ok(String(teamMembers.createRule).includes('owner = @request.auth.id'));
    assert.ok(teamMembers.indexes.some((idx: string) => idx.includes('(owner, email)')));
  });

  it('guards role privilege escalation, prevents owner reassignment, and aligns v0.22 hooks', () => {
    const users = findCollection('users');
    assert.equal(Object.hasOwn(users, 'manageRule'), false, 'top-level manageRule should be removed for v0.23 safety');
    assert.match(String(users.updateRule), /@request\.data\.role:isset = false \|\| @request\.data\.role = role/);
    assert.doesNotMatch(String(users.updateRule), /:changed\b/, 'PocketBase v0.22 does not support :changed');
    assert.match(String(users.createRule), /@request\.data\.role:isset = false/);

    assert.equal(/\be\.auth\b/.test(hooksSource), false, 'main.pb.js must use $apis.requestInfo(ctx) instead of e.auth in v0.22.57');
    assert.equal(hooksSource.includes('_superusers'), false, 'main.pb.js must check reqInfo.admin instead of _superusers');
    assert.equal(hooksSource.includes('e.records.forEach'), false, 'PocketBase Goja e.records is a Go slice without Array.prototype.forEach');
    assert.ok(hooksSource.includes('junctionGetActor'));
    assert.ok(hooksSource.includes('onRecordBeforeCreateRequest') && hooksSource.includes('e.record.set("role", "candidate")'));
    assert.ok(hooksSource.includes('onRecordAfterAuthWithOAuth2Request'));
    assert.ok(hooksSource.includes('junctionRefreshCvMetrics'));
    assert.ok(hooksSource.includes('original.getString("cvArtifact")'));
    assert.ok(hooksSource.includes('"scraped_jobs"'));
    assert.ok(hooksSource.includes('"team_members"'));
    assert.ok(hooksSource.includes('/api/junction/gmail/oauth/init'));
    assert.ok(hooksSource.includes('/api/junction/gmail/oauth/callback'));
    assert.ok(hooksSource.includes('/api/junction/gmail/sync'));
    assert.ok(hooksSource.includes('/api/junction/team/invite'));
  });
});

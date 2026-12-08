import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

const collections = JSON.parse(await readFile(new URL('../pocketbase/pb_schema.json', import.meta.url)));
const migrationFiles = (await readdir(new URL('../pocketbase/pb_migrations/', import.meta.url))).filter(name => name.endsWith('.js')).sort();
const migration = (await Promise.all(migrationFiles.map(name => readFile(new URL(`../pocketbase/pb_migrations/${name}`, import.meta.url), 'utf8')))).join('\n');
const byName = new Map(collections.map((collection) => [collection.name, collection]));

assert.equal(byName.get('users')?.type, 'auth');
const usersCol = byName.get('users');
assert.equal(Object.hasOwn(usersCol, 'manageRule'), false, 'users must not keep conflicting top-level manageRule');
assert.equal(usersCol.options?.manageRule, null, 'users.options.manageRule must stay null (admin-only)');
assert.match(String(usersCol.createRule), /@request\.data\.role:isset\s*=\s*false/);
assert.match(String(usersCol.updateRule), /@request\.data\.role:isset\s*=\s*false\s*\|\|\s*@request\.data\.role\s*=\s*role/);
assert.match(String(usersCol.updateRule), /@request\.data\.lastBriefingAt:isset\s*=\s*false\s*\|\|\s*@request\.data\.lastBriefingAt\s*=\s*lastBriefingAt/);
assert.match(String(usersCol.updateRule), /@request\.data\.telegramDeliveryStatus:isset\s*=\s*false\s*\|\|\s*@request\.data\.telegramDeliveryStatus\s*=\s*telegramDeliveryStatus/);
assert.doesNotMatch(String(usersCol.updateRule), /:changed\b/, 'PocketBase v0.22 does not support :changed rule modifier');
const avatarField = usersCol.schema.find((field) => field.name === 'avatar');
assert.equal(avatarField?.options?.mimeTypes?.includes('image/svg+xml'), false, 'users.avatar must exclude SVG upload');

for (const name of ['applications', 'interviews', 'cv_artifacts', 'applyflow_drafts', 'candidate_profiles', 'job_leads', 'gmail_connections', 'application_events', 'recruitment_notifications', 'offers', 'professional_contacts', 'scraped_jobs', 'team_members']) {
  const collection = byName.get(name);
  assert.ok(collection, `${name} collection is missing`);
  for (const ruleName of ['listRule', 'viewRule', 'createRule', 'updateRule', 'deleteRule']) {
    assert.match(String(collection[ruleName]), /@request\.auth\.id\s*!=\s*""/, `${name}.${ruleName} must require authenticated user`);
    assert.match(String(collection[ruleName]), /owner\s*=\s*@request\.auth\.id/, `${name}.${ruleName} must restrict owner`);
  }
  assert.match(String(collection.updateRule), /@request\.data\.owner:isset\s*=\s*false\s*\|\|\s*@request\.data\.owner\s*=\s*owner/, `${name}.updateRule must forbid owner reassignment`);
  assert.doesNotMatch(String(collection.updateRule), /:changed\b/, `${name}.updateRule must use v0.22-compatible :isset guards instead of :changed`);
  assert.ok(collection.schema.some((field) => field.name === 'owner'), `${name}.owner is missing`);
}
assert.equal(byName.get('applications').schema.find((field) => field.name === 'cvArtifact').options.collectionId, 'cv_artifacts');
assert.match(byName.get('applications').createRule, /cvArtifact\.owner = @request\.auth\.id/);
assert.match(byName.get('applications').createRule, /leadSource\.owner = @request\.auth\.id/);
assert.match(byName.get('job_leads').createRule, /promotedApplication\.owner = @request\.auth\.id/);
assert.match(byName.get('recruitment_notifications').createRule, /matchedApplication\.owner = @request\.auth\.id/);
assert.match(byName.get('professional_contacts').createRule, /associatedApplication\.owner = @request\.auth\.id/);
assert.match(byName.get('offers').createRule, /application\.owner = @request\.auth\.id/);
assert.ok(byName.get('applications').indexes.some((index) => index.includes('(owner, created)')));
assert.ok(byName.get('applications').indexes.some((index) => index.includes('(owner, cvArtifact)')));
assert.ok(byName.get('applications').indexes.some((index) => index.includes('(owner, externalJobId)')));
assert.ok(byName.get('interviews').indexes.some((index) => index.includes('(owner, application)')));
assert.equal(byName.get('applyflow_drafts').schema.find((field) => field.name === 'selectedCvArtifact').options.collectionId, 'cv_artifacts');
assert.match(byName.get('applyflow_drafts').createRule, /selectedCvArtifact\.owner = @request\.auth\.id/);
assert.ok(byName.get('team_members').indexes.some((index) => index.includes('(owner, email)')));
for (const collection of collections) {
  assert.match(migration, new RegExp(`(?:"name"|name)\\s*:\\s*"${collection.name}"`), `${collection.name} missing from initial migration`);
  for (const field of collection.schema) {
    assert.match(migration, new RegExp(`(?:"name"|name)\\s*:\\s*"${field.name}"`), `${collection.name}.${field.name} missing from initial migration`);
  }
}
console.log(`schema ok: ${collections.length} collections, owner rules present`);

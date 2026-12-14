import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRealtimeApplicationEvent,
  fetchAllApplicationsSequentially,
  validateStatusTransition,
  type PageableCollection,
} from '../application-helpers.ts';
import type { Application } from '../../lib/pb-types.ts';

function makeApp(id: string, status: Application['status'] = 'Wishlist'): Application {
  return {
    id,
    company: `Company ${id}`,
    position: 'Engineer',
    location: 'Jakarta',
    type: 'In-house',
    mode: 'Remote',
    salaryMin: 15000000,
    salaryMax: 20000000,
    salaryPeriod: 'monthly',
    status,
    sentAt: '2026-12-01',
    cvVersion: 'v1',
  };
}

test('fetchAllApplicationsSequentially fetches pages one at a time without concurrent bursts', async () => {
  let activeRequests = 0;
  let maxConcurrent = 0;
  const requestedPages: number[] = [];

  const mockCollection: PageableCollection<Application> = {
    async getList(page) {
      activeRequests++;
      maxConcurrent = Math.max(maxConcurrent, activeRequests);
      requestedPages.push(page);
      await new Promise((r) => setTimeout(r, 5));
      activeRequests--;
      return {
        totalPages: 3,
        items: [makeApp(`p${page}`)],
      };
    },
  };

  const result = await fetchAllApplicationsSequentially(mockCollection, 200);
  assert.equal(maxConcurrent, 1);
  assert.deepEqual(requestedPages, [1, 2, 3]);
  assert.deepEqual(
    result.map((a) => a.id),
    ['p1', 'p2', 'p3']
  );
});

test('fetchAllApplicationsSequentially stops early when cancelled', async () => {
  let cancelled = false;
  const requestedPages: number[] = [];

  const mockCollection: PageableCollection<Application> = {
    async getList(page) {
      requestedPages.push(page);
      if (page === 1) cancelled = true;
      return { totalPages: 4, items: [makeApp(`p${page}`)] };
    },
  };

  const result = await fetchAllApplicationsSequentially(mockCollection, 200, () => cancelled);
  assert.deepEqual(requestedPages, [1]);
  assert.equal(result.length, 1);
});

test('applyRealtimeApplicationEvent handles create (deduped), update, and delete', () => {
  const a1 = makeApp('a1', 'Wishlist');
  const a2 = makeApp('a2', 'Applied');

  const afterCreate = applyRealtimeApplicationEvent([a1], 'create', a2);
  assert.deepEqual(
    afterCreate.map((a) => a.id),
    ['a2', 'a1']
  );

  // Duplicate create event must not duplicate records
  const afterDupCreate = applyRealtimeApplicationEvent(afterCreate, 'create', a2);
  assert.equal(afterDupCreate.length, 2);

  const updatedA2 = makeApp('a2', 'Interview');
  const afterUpdate = applyRealtimeApplicationEvent(afterCreate, 'update', updatedA2);
  assert.equal(afterUpdate.find((a) => a.id === 'a2')?.status, 'Interview');

  const afterDelete = applyRealtimeApplicationEvent(afterUpdate, 'delete', a1);
  assert.deepEqual(
    afterDelete.map((a) => a.id),
    ['a2']
  );
});

test('validateStatusTransition enforces monotonic hierarchy and guards Offer -> Rejected', () => {
  assert.equal(validateStatusTransition('Wishlist', 'Applied'), null);
  assert.equal(validateStatusTransition('Applied', 'Interview'), null);
  assert.equal(validateStatusTransition('Interview', 'Offer'), null);
  assert.equal(validateStatusTransition('Applied', 'Applied'), null);
  assert.equal(validateStatusTransition('Applied', 'Rejected'), null);
  assert.equal(validateStatusTransition('Screening', 'Ghosted'), null);

  assert.match(validateStatusTransition('Interview', 'Screening') || '', /Regresi status ditolak/);
  assert.match(validateStatusTransition('Offer', 'Wishlist') || '', /Regresi status ditolak/);
  assert.match(validateStatusTransition('Offer', 'Rejected') || '', /Inkonsistensi status/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearGuestLocalData,
  inspectGuestLocalData,
  writeScopedJson,
} from '../storage-scope.ts';

function makeMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.has(k) ? map.get(k)! : null;
    },
    key(idx: number) {
      return Array.from(map.keys())[idx] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, String(v));
    },
  };
}

test('inspectGuestLocalData collects ::guest records and clearGuestLocalData clears only guest scope', () => {
  const store = makeMemoryStorage();
  writeScopedJson(
    'career_crm_mock_applications',
    [{ id: 'loc-1', company: 'Startup ID', position: 'Full-Stack', status: 'Applied' }],
    store,
    null
  );
  writeScopedJson('career_crm_interviews', [{ id: 'int-1', application: 'loc-1' }], store, null);
  writeScopedJson('career_crm_mock_applications', [{ id: 'cloud-1', company: 'Cloud Co' }], store, 'user123');

  const snap = inspectGuestLocalData(store);
  assert.equal(snap.hasData, true);
  assert.equal(snap.applicationCount, 1);
  assert.equal(snap.interviewCount, 1);

  clearGuestLocalData(store);
  const afterClear = inspectGuestLocalData(store);
  assert.equal(afterClear.hasData, false);
  assert.equal(afterClear.applicationCount, 0);

  // Cloud user's scoped key remains completely untouched
  assert.ok(store.getItem('career_crm_mock_applications::user_user123'));
});

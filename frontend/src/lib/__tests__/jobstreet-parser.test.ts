import test from 'node:test';
import assert from 'node:assert/strict';
import { parseJobStreetNotification } from '../jobstreet-parser.ts';

test('parseJobStreetNotification returns null for empty input', () => {
  assert.equal(parseJobStreetNotification('   \n '), null);
});

test('parseJobStreetNotification parses Indonesian and English viewed emails', () => {
  const idMatch = parseJobStreetNotification(
    'Subjek: PT Teknologi Nusantara telah melihat lamaranmu untuk Senior Backend Engineer'
  );
  assert.equal(idMatch?.company, 'PT Teknologi Nusantara');
  assert.equal(idMatch?.position, 'Senior Backend Engineer');
  assert.equal(idMatch?.eventType, 'employer_viewed');
  assert.equal(idMatch?.confidence, 95);

  const enMatch = parseJobStreetNotification(
    'Acme Labs viewed your application for Staff Frontend Engineer'
  );
  assert.equal(enMatch?.company, 'Acme Labs');
  assert.equal(enMatch?.position, 'Staff Frontend Engineer');
  assert.equal(enMatch?.eventType, 'employer_viewed');
});

test('parseJobStreetNotification parses interview invitation and fallback metadata lines', () => {
  const interview = parseJobStreetNotification(
    'Undangan Interview online di Bank Digital ID untuk Platform Engineer'
  );
  assert.equal(interview?.company, 'Bank Digital ID');
  assert.equal(interview?.position, 'Platform Engineer');
  assert.equal(interview?.eventType, 'interview_invited');

  const fallback = parseJobStreetNotification(
    'PT Maju Jaya\nPosition: DevOps Specialist\nMohon konfirmasi jadwal wawancara Anda.'
  );
  assert.equal(fallback?.company, 'PT Maju Jaya');
  assert.equal(fallback?.position, 'DevOps Specialist');
  assert.equal(fallback?.eventType, 'interview_invited');
  assert.equal(fallback?.confidence, 80);
});

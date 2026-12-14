import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const helpers = require('../../../../pocketbase/pb_hooks/lib/helpers.js') as {
  isSafePublicHttpsUrl: (url: string) => boolean;
  buildInterviewsIcs: (items: Array<Record<string, unknown>>, calendarName?: string) => string;
  parseJobFeedPayload: (raw: string, sourceName: string, sourceUrl: string, limit?: number) => Array<Record<string, unknown>>;
  parseLlmJsonFromResponse: (raw: string) => Record<string, unknown> | null;
  buildDeterministicAiAssist: (task: string, input: Record<string, unknown>, profileCtx: Record<string, unknown>) => Record<string, unknown>;
};

test('isSafePublicHttpsUrl blocks SSRF vectors and permits valid public HTTPS URLs', () => {
  assert.equal(helpers.isSafePublicHttpsUrl('https://remotive.com/api/remote-jobs'), true);
  assert.equal(helpers.isSafePublicHttpsUrl('https://weworkremotely.com/remote-jobs.rss'), true);

  assert.equal(helpers.isSafePublicHttpsUrl('http://remotive.com/api/remote-jobs'), false);
  assert.equal(helpers.isSafePublicHttpsUrl('https://localhost/feed'), false);
  assert.equal(helpers.isSafePublicHttpsUrl('https://127.0.0.1/feed'), false);
  assert.equal(helpers.isSafePublicHttpsUrl('https://169.254.169.254/latest/meta-data/'), false);
  assert.equal(helpers.isSafePublicHttpsUrl('https://10.0.0.5/internal.rss'), false);
  assert.equal(helpers.isSafePublicHttpsUrl('https://192.168.1.1/feed'), false);
  assert.equal(helpers.isSafePublicHttpsUrl('https://[::1]/feed'), false);
  assert.equal(helpers.isSafePublicHttpsUrl('https://metadata.google.internal/'), false);
  assert.equal(helpers.isSafePublicHttpsUrl('https://remotive.com:8443/feed'), false);
  assert.equal(helpers.isSafePublicHttpsUrl('https://8.8.8.8/feed'), false);
});

test('buildInterviewsIcs emits RFC 5545 VCALENDAR with escaped metadata and UTC timestamps', () => {
  const ics = helpers.buildInterviewsIcs(
    [
      {
        id: 'iv-101',
        round: 'System Design',
        company: 'Acme, Inc; Nusantara',
        position: 'Senior Backend',
        scheduledAt: '2026-12-20 09:30:00.000Z',
        meetingLink: 'https://meet.google.com/abc-def',
        prepNotes: 'Line 1\nLine 2',
      },
    ],
    'ApplyFlow Test Cal'
  );

  assert.match(ics, /^BEGIN:VCALENDAR/);
  assert.match(ics, /X-WR-CALNAME:ApplyFlow Test Cal/);
  assert.match(ics, /BEGIN:VEVENT/);
  assert.match(ics, /DTSTART:20261220T093000Z/);
  assert.match(ics, /DTEND:20261220T103000Z/);
  assert.match(ics, /SUMMARY:Interview System Design - Acme\\, Inc\\; Nusantara \(Senior Backend\)/);
  assert.match(ics, /DESCRIPTION:.*Line 1\\nLine 2/);
  assert.match(ics, /END:VCALENDAR\r\n$/);
});

test('parseJobFeedPayload parses JSON APIs and RSS/Atom XML feeds cleanly', () => {
  const jsonFeed = JSON.stringify({
    jobs: [
      {
        id: 42,
        title: 'Senior Go Engineer',
        company_name: 'Nusantara Cloud',
        url: 'https://example.com/jobs/42',
        candidate_required_location: 'Remote APAC',
        tags: ['Go', 'Docker'],
        description: '<p>Build resilient <b>APIs</b> &amp; microservices.</p>',
        publication_date: '2026-12-10T00:00:00',
      },
    ],
  });
  const jsonItems = helpers.parseJobFeedPayload(jsonFeed, 'Remotive', 'https://remotive.com', 10);
  assert.equal(jsonItems.length, 1);
  assert.equal(jsonItems[0].title, 'Senior Go Engineer');
  assert.equal(jsonItems[0].company, 'Nusantara Cloud');
  assert.equal(jsonItems[0].workMode, 'Remote');
  assert.match(String(jsonItems[0].description), /Build resilient APIs & microservices\./);

  const rssFeed = `<?xml version="1.0"?>
  <rss><channel>
    <item>
      <title><![CDATA[TechCorp: Staff Frontend Engineer]]></title>
      <link>https://techcorp.example/jobs/1</link>
      <description><![CDATA[<p>React + TypeScript hybrid role</p>]]></description>
      <pubDate>Thu, 10 Dec 2026 10:00:00 GMT</pubDate>
    </item>
  </channel></rss>`;
  const rssItems = helpers.parseJobFeedPayload(rssFeed, 'Custom RSS', 'https://techcorp.example/feed', 10);
  assert.equal(rssItems.length, 1);
  assert.equal(rssItems[0].company, 'TechCorp');
  assert.equal(rssItems[0].title, 'Staff Frontend Engineer');
  assert.equal(rssItems[0].workMode, 'Hybrid');
});

test('parseLlmJsonFromResponse and buildDeterministicAiAssist handle fenced JSON and all tasks', () => {
  const parsed = helpers.parseLlmJsonFromResponse('```json\n{"score": 88, "summary": "Strong Go fit"}\n```');
  assert.equal(parsed?.score, 88);
  assert.equal(helpers.parseLlmJsonFromResponse('not json'), null);

  const profile = { headline: 'Backend Engineer', skills: ['Go', 'PostgreSQL', 'Docker'], experienceSummary: '6 tahun skala besar' };
  const input = { title: 'Platform Engineer', company: 'FinPay', rawJd: 'Need Go, Docker, Kubernetes & TypeScript' };

  const analyze = helpers.buildDeterministicAiAssist('analyze_job', input, profile);
  assert.equal(typeof analyze.score, 'number');
  assert.ok(Array.isArray(analyze.matchedSkills));

  const cover = helpers.buildDeterministicAiAssist('draft_cover_letter', input, profile);
  assert.match(String(cover.subject), /Platform Engineer/);
  assert.match(String(cover.draft), /FinPay/);

  const star = helpers.buildDeterministicAiAssist('star_coach', input, profile);
  assert.ok(String(star.situation).length > 10);
  assert.ok(Array.isArray(star.coachingTips));
});

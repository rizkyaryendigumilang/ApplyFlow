import { useEffect, useMemo, useState } from 'react';
import type { Application, Interview, JobLead } from '../lib/pb-types';
import { getActiveUserId } from '../lib/pocketbase';
import { readScopedJson } from '../lib/storage-scope';
import { daysSince, responseRate } from '../lib/utils';

function getReadNotificationsMap(): Record<string, boolean> {
  return readScopedJson<Record<string, boolean>>('junction_read_notifications', {}, undefined, getActiveUserId());
}

export type AppMetricTuple = [string, string | number, string];

export interface AppFollowUpItem {
  date: string;
  title: string;
  detail: string;
}

export function useAppStats({
  applications,
  interviews,
  jobLeads,
  query,
}: {
  applications: Application[];
  interviews: Interview[];
  jobLeads: JobLead[];
  query: string;
}) {
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return applications;
    return applications.filter((a) =>
      `${a.company} ${a.position} ${a.location}`.toLowerCase().includes(q)
    );
  }, [applications, query]);

  const metrics: AppMetricTuple[] = useMemo(() => {
    const activeCount = applications.filter(
      (a) => !['Rejected', 'Ghosted'].includes(a.status)
    ).length;
    const positiveCount = applications.filter((a) =>
      ['Viewed', 'Screening', 'Interview', 'Offer'].includes(a.status)
    ).length;
    const viewedCount = applications.filter((a) => a.status === 'Viewed').length;
    const interviewOrOfferCount = applications.filter((a) =>
      ['Interview', 'Offer'].includes(a.status)
    ).length;

    return [
      ['Active pipeline', activeCount, 'current roles'],
      [
        'Response rate',
        `${responseRate(positiveCount, applications.length)}%`,
        'viewed, screening, interview, offer',
      ],
      ['Viewed & Seen', viewedCount, 'seen by employer (JobStreet)'],
      ['Interviews & Offers', interviewOrOfferCount, 'active interview & offer stages'],
    ];
  }, [applications]);

  const followups: AppFollowUpItem[] = useMemo(() => {
    const applicationFollowups = applications
      .filter((a) => a.nextFollowUp)
      .sort((a, b) => new Date(a.nextFollowUp!).getTime() - new Date(b.nextFollowUp!).getTime())
      .slice(0, 2)
      .map((a) => ({
        date: a.nextFollowUp!,
        title: `${a.company} · ${a.position}`,
        detail: a.contactName ? `Follow up with ${a.contactName}` : 'Follow-up is due',
      }));

    const interviewFollowups = interviews
      .filter((i) => i.scheduledAt && i.status === 'Scheduled')
      .slice(0, 2)
      .map((i) => {
        const application = applications.find((a) => a.id === i.application);
        return {
          date: i.scheduledAt!,
          title: `${application?.company || 'Interview'} · ${i.round}`,
          detail: 'Scheduled interview round',
        };
      });

    return [...applicationFollowups, ...interviewFollowups]
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .slice(0, 2);
  }, [applications, interviews]);

  const [readNotifsVersion, setReadNotifsVersion] = useState(0);

  useEffect(() => {
    const syncRead = () => setReadNotifsVersion((v) => v + 1);
    window.addEventListener('junction-notifications-read', syncRead);
    window.addEventListener('storage', syncRead);
    return () => {
      window.removeEventListener('junction-notifications-read', syncRead);
      window.removeEventListener('storage', syncRead);
    };
  }, []);

  const unreadAlertsCount = useMemo(() => {
    void readNotifsVersion;
    const readMap = getReadNotificationsMap();
    const now = Date.now();
    const ghostingCount = applications.filter(
      (a) =>
        !readMap[`ghost-${a.id}`] &&
        ['Applied', 'Viewed'].includes(a.status) &&
        daysSince(a.sentAt) >= 14
    ).length;
    const dueCount = applications.filter(
      (a) =>
        !readMap[`followup-${a.id}`] &&
        a.nextFollowUp &&
        new Date(a.nextFollowUp).getTime() <= now
    ).length;
    return ghostingCount + dueCount;
  }, [applications, readNotifsVersion]);

  const sidebarCounts = useMemo(
    () => ({
      pipeline: applications.filter((a) => !['Rejected', 'Ghosted'].includes(a.status)).length,
      jobHunter: jobLeads.filter((l) => l.matchScore >= 80).length,
      inbox: applications.filter((a) => a.status === 'Viewed').length,
      offers: applications.filter((a) => a.status === 'Offer').length,
    }),
    [applications, jobLeads]
  );

  return {
    filtered,
    metrics,
    followups,
    unreadAlertsCount,
    sidebarCounts,
  };
}

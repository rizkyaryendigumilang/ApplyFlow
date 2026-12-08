import { useState, useEffect, useCallback } from 'react';
import { pb, isOfflineMode, getActiveUserId } from '../lib/pocketbase';
import { readScopedJson, writeScopedJson } from '../lib/storage-scope';
import type { JobLead } from '../lib/pb-types';

const STORAGE_KEY = 'career_crm_job_leads';

export function useJobLeads() {
  const userId = getActiveUserId();
  const [leads, setLeads] = useState<JobLead[]>(() =>
    readScopedJson<JobLead[]>(STORAGE_KEY, [], undefined, userId)
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchLeads = useCallback(async () => {
    const activeUid = getActiveUserId();
    if (isOfflineMode() || !activeUid) {
      setLeads(readScopedJson<JobLead[]>(STORAGE_KEY, [], undefined, null));
      return;
    }
    setLoading(true);
    try {
      const records = await pb.collection('job_leads').getFullList<JobLead>({
        sort: '-created',
        requestKey: null,
      });
      setLeads(records);
      writeScopedJson(STORAGE_KEY, records, undefined, activeUid);
      setError(null);
    } catch (err: unknown) {
      console.warn('Could not load job leads from PocketBase:', err);
      setLeads(readScopedJson<JobLead[]>(STORAGE_KEY, [], undefined, activeUid));
      setError('Showing locally cached job leads.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLeads(readScopedJson<JobLead[]>(STORAGE_KEY, [], undefined, userId));
    void fetchLeads();
  }, [userId, fetchLeads]);

  const addLead = async (leadData: Omit<JobLead, 'id'>) => {
    const activeUid = getActiveUserId();
    const tempId = `lead-${Date.now()}`;
    const newLead: JobLead = { ...leadData, id: tempId, created: new Date().toISOString() };
    const updated = [newLead, ...leads];
    setLeads(updated);
    writeScopedJson(STORAGE_KEY, updated, undefined, activeUid);

    if (!isOfflineMode() && activeUid) {
      try {
        const record = await pb.collection('job_leads').create<JobLead>({
          ...leadData,
          owner: activeUid,
        });
        const synced = updated.map((l) => (l.id === tempId ? record : l));
        setLeads(synced);
        writeScopedJson(STORAGE_KEY, synced, undefined, activeUid);
        return record;
      } catch (err: unknown) {
        console.error('Failed to save job lead to PocketBase:', err);
      }
    }
    return newLead;
  };

  const updateLeadStatus = async (id: string, status: JobLead['status']) => {
    const activeUid = getActiveUserId();
    const updated = leads.map((l) => (l.id === id ? { ...l, status, updated: new Date().toISOString() } : l));
    setLeads(updated);
    writeScopedJson(STORAGE_KEY, updated, undefined, activeUid);

    if (!isOfflineMode() && activeUid && !id.startsWith('seed-') && !id.startsWith('lead-')) {
      try {
        await pb.collection('job_leads').update(id, { status });
      } catch (err: unknown) {
        console.error('Failed to update lead status in PocketBase:', err);
      }
    }
  };

  const deleteLead = async (id: string) => {
    const activeUid = getActiveUserId();
    const updated = leads.filter((l) => l.id !== id);
    setLeads(updated);
    writeScopedJson(STORAGE_KEY, updated, undefined, activeUid);

    if (!isOfflineMode() && activeUid && !id.startsWith('seed-') && !id.startsWith('lead-')) {
      try {
        await pb.collection('job_leads').delete(id);
      } catch (err: unknown) {
        console.error('Failed to delete lead from PocketBase:', err);
      }
    }
  };

  return {
    leads,
    loading,
    error,
    addLead,
    updateLeadStatus,
    deleteLead,
    reload: fetchLeads,
  };
}

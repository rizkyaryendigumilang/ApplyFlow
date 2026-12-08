import { useState, useEffect, useCallback } from 'react';
import { pb, isOfflineMode, getActiveUserId } from '../lib/pocketbase';
import { readScopedJson, writeScopedJson } from '../lib/storage-scope';
import type { ProfessionalContact } from '../lib/pb-types';

const STORAGE_KEY = 'career_crm_professional_contacts';

export function useProfessionalContacts() {
  const userId = getActiveUserId();
  const [contacts, setContacts] = useState<ProfessionalContact[]>(() =>
    readScopedJson<ProfessionalContact[]>(STORAGE_KEY, [], undefined, userId)
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchContacts = useCallback(async () => {
    const activeUid = getActiveUserId();
    if (isOfflineMode() || !activeUid) {
      setContacts(readScopedJson<ProfessionalContact[]>(STORAGE_KEY, [], undefined, null));
      return;
    }
    setLoading(true);
    try {
      const records = await pb.collection('professional_contacts').getFullList<ProfessionalContact>({
        sort: '-lastContactDate',
        requestKey: null,
      });
      setContacts(records);
      writeScopedJson(STORAGE_KEY, records, undefined, activeUid);
      setError(null);
    } catch (err: unknown) {
      console.warn('Could not load professional contacts from PocketBase:', err);
      setContacts(readScopedJson<ProfessionalContact[]>(STORAGE_KEY, [], undefined, activeUid));
      setError('Showing locally cached contacts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setContacts(readScopedJson<ProfessionalContact[]>(STORAGE_KEY, [], undefined, userId));
    void fetchContacts();
  }, [userId, fetchContacts]);

  const addContact = async (data: Omit<ProfessionalContact, 'id' | 'created'>) => {
    const activeUid = getActiveUserId();
    const tempId = `con-${Date.now()}`;
    const newContact: ProfessionalContact = {
      ...data,
      id: tempId,
      created: new Date().toISOString(),
      updated: new Date().toISOString(),
    };
    const updated = [newContact, ...contacts];
    setContacts(updated);
    writeScopedJson(STORAGE_KEY, updated, undefined, activeUid);

    if (!isOfflineMode() && activeUid) {
      try {
        const record = await pb.collection('professional_contacts').create<ProfessionalContact>({
          ...data,
          owner: activeUid,
        });
        const synced = updated.map((c) => (c.id === tempId ? record : c));
        setContacts(synced);
        writeScopedJson(STORAGE_KEY, synced, undefined, activeUid);
        return record;
      } catch (err) {
        console.error('Failed to create professional contact in PocketBase:', err);
      }
    }
    return newContact;
  };

  const updateContact = async (id: string, patch: Partial<ProfessionalContact>) => {
    const activeUid = getActiveUserId();
    const updated = contacts.map((c) =>
      c.id === id ? { ...c, ...patch, updated: new Date().toISOString() } : c
    );
    setContacts(updated);
    writeScopedJson(STORAGE_KEY, updated, undefined, activeUid);

    if (!isOfflineMode() && activeUid) {
      try {
        await pb.collection('professional_contacts').update(id, patch);
      } catch (err) {
        console.error('Failed to update professional contact in PocketBase:', err);
      }
    }
  };

  const deleteContact = async (id: string) => {
    const activeUid = getActiveUserId();
    const updated = contacts.filter((c) => c.id !== id);
    setContacts(updated);
    writeScopedJson(STORAGE_KEY, updated, undefined, activeUid);

    if (!isOfflineMode() && activeUid) {
      try {
        await pb.collection('professional_contacts').delete(id);
      } catch (err) {
        console.error('Failed to delete professional contact from PocketBase:', err);
      }
    }
  };

  return {
    contacts,
    loading,
    error,
    addContact,
    updateContact,
    deleteContact,
    refreshContacts: fetchContacts,
  };
}

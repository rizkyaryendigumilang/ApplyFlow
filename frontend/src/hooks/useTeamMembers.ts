import { useCallback, useEffect, useState } from 'react';
import { getActiveUserId, isOfflineMode, pb } from '../lib/pocketbase';
import { readScopedJson, writeScopedJson } from '../lib/storage-scope';
import type { TeamMemberRecord, TeamMemberRole, TeamMemberStatus } from '../lib/pb-types';

const STORAGE_KEY = 'career_crm_team_members';

function loadLocalMembers(userId?: string | null): TeamMemberRecord[] {
  const parsed = readScopedJson<TeamMemberRecord[]>(STORAGE_KEY, [], undefined, userId);
  return Array.isArray(parsed) ? parsed : [];
}

function saveLocalMembers(items: TeamMemberRecord[], userId?: string | null) {
  writeScopedJson(STORAGE_KEY, items, undefined, userId);
}

export function useTeamMembers() {
  const userId = getActiveUserId();
  const [members, setMembers] = useState<TeamMemberRecord[]>(() => loadLocalMembers(userId));
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    const activeUid = getActiveUserId();
    if (isOfflineMode() || !activeUid) {
      setMembers(loadLocalMembers(null));
      return;
    }
    setLoading(true);
    try {
      const records = await pb.collection('team_members').getFullList<TeamMemberRecord>({
        sort: 'created',
        requestKey: null,
      });
      setMembers(records);
      saveLocalMembers(records, activeUid);
    } catch (err) {
      console.warn('Could not load team members:', err);
      setMembers(loadLocalMembers(activeUid));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setMembers(loadLocalMembers(userId));
    void reload();
  }, [userId, reload]);

  const inviteMember = async (input: {
    name: string;
    email: string;
    role: TeamMemberRole;
  }): Promise<{ member: TeamMemberRecord; emailDispatched: boolean; message: string }> => {
    const cleanName = input.name.trim();
    const cleanEmail = input.email.trim().toLowerCase();
    const nowIso = new Date().toISOString();

    if (isOfflineMode() || !pb.authStore.isValid) {
      const existingIdx = members.findIndex((m) => m.email.toLowerCase() === cleanEmail);
      const localRec: TeamMemberRecord =
        existingIdx >= 0
          ? {
              ...members[existingIdx],
              name: cleanName,
              role: input.role,
              lastInviteSentAt: nowIso,
            }
          : {
              id: `usr-local-${Date.now()}`,
              name: cleanName,
              email: cleanEmail,
              role: input.role,
              status: 'Invited',
              lastInviteSentAt: nowIso,
              created: nowIso,
            };
      const next =
        existingIdx >= 0
          ? members.map((m, i) => (i === existingIdx ? localRec : m))
          : [...members, localRec];
      setMembers(next);
      saveLocalMembers(next, null);
      return {
        member: localRec,
        emailDispatched: false,
        message: 'Undangan disimpan di penyimpanan lokal (mode offline).',
      };
    }

    const response = (await pb.send('/api/junction/team/invite', {
      method: 'POST',
      body: {
        name: cleanName,
        email: cleanEmail,
        role: input.role,
      },
    })) as { member: TeamMemberRecord; emailDispatched: boolean; message: string };

    const activeUid = getActiveUserId();
    setMembers((prev) => {
      const exists = prev.some((m) => m.id === response.member.id);
      const next = exists
        ? prev.map((m) => (m.id === response.member.id ? response.member : m))
        : [...prev, response.member];
      saveLocalMembers(next, activeUid);
      return next;
    });
    return response;
  };

  const updateMemberStatus = async (id: string, status: TeamMemberStatus) => {
    const activeUid = getActiveUserId();
    const joinedAt = status === 'Active' ? new Date().toISOString() : undefined;
    const prevSnapshot = members;
    setMembers((prev) => {
      const next = prev.map((m) =>
        m.id === id ? { ...m, status, ...(joinedAt ? { joinedAt } : {}) } : m
      );
      saveLocalMembers(next, activeUid);
      return next;
    });

    if (!isOfflineMode() && activeUid && !id.startsWith('usr-local-')) {
      try {
        const updated = await pb.collection('team_members').update<TeamMemberRecord>(id, {
          status,
          ...(joinedAt ? { joinedAt } : {}),
        });
        setMembers((prev) => {
          const next = prev.map((m) => (m.id === id ? updated : m));
          saveLocalMembers(next, activeUid);
          return next;
        });
      } catch (err) {
        setMembers(prevSnapshot);
        saveLocalMembers(prevSnapshot, activeUid);
        console.error('Failed to update team member status:', err);
      }
    }
  };

  const removeMember = async (id: string) => {
    const activeUid = getActiveUserId();
    const prevSnapshot = members;
    setMembers((prev) => {
      const next = prev.filter((m) => m.id !== id);
      saveLocalMembers(next, activeUid);
      return next;
    });

    if (!isOfflineMode() && activeUid && !id.startsWith('usr-local-')) {
      try {
        await pb.collection('team_members').delete(id);
      } catch (err) {
        setMembers(prevSnapshot);
        saveLocalMembers(prevSnapshot, activeUid);
        console.error('Failed to remove team member:', err);
      }
    }
  };

  return {
    members,
    loading,
    inviteMember,
    updateMemberStatus,
    removeMember,
    reload,
  };
}

import { useCallback, useEffect, useState } from 'react';
import { isOfflineMode, pb } from '../lib/pocketbase';
import type { TeamMemberRecord, TeamMemberRole, TeamMemberStatus } from '../lib/pb-types';

const STORAGE_KEY = 'career_crm_team_members';

function loadLocalMembers(): TeamMemberRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalMembers(items: TeamMemberRecord[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export function useTeamMembers() {
  const [members, setMembers] = useState<TeamMemberRecord[]>(loadLocalMembers);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    if (isOfflineMode() || !pb.authStore.isValid) {
      setMembers(loadLocalMembers());
      return;
    }
    setLoading(true);
    try {
      const records = await pb.collection('team_members').getFullList<TeamMemberRecord>({
        sort: 'created',
      });
      setMembers(records);
      saveLocalMembers(records);
    } catch (err) {
      console.warn('Could not load team members:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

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
      saveLocalMembers(next);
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

    setMembers((prev) => {
      const exists = prev.some((m) => m.id === response.member.id);
      const next = exists
        ? prev.map((m) => (m.id === response.member.id ? response.member : m))
        : [...prev, response.member];
      saveLocalMembers(next);
      return next;
    });
    return response;
  };

  const updateMemberStatus = async (id: string, status: TeamMemberStatus) => {
    const joinedAt = status === 'Active' ? new Date().toISOString() : undefined;
    setMembers((prev) => {
      const next = prev.map((m) =>
        m.id === id ? { ...m, status, ...(joinedAt ? { joinedAt } : {}) } : m
      );
      saveLocalMembers(next);
      return next;
    });

    if (!isOfflineMode() && pb.authStore.isValid && !id.startsWith('usr-local-')) {
      try {
        const updated = await pb.collection('team_members').update<TeamMemberRecord>(id, {
          status,
          ...(joinedAt ? { joinedAt } : {}),
        });
        setMembers((prev) => {
          const next = prev.map((m) => (m.id === id ? updated : m));
          saveLocalMembers(next);
          return next;
        });
      } catch (err) {
        console.error('Failed to update team member status:', err);
      }
    }
  };

  const removeMember = async (id: string) => {
    setMembers((prev) => {
      const next = prev.filter((m) => m.id !== id);
      saveLocalMembers(next);
      return next;
    });

    if (!isOfflineMode() && pb.authStore.isValid && !id.startsWith('usr-local-')) {
      try {
        await pb.collection('team_members').delete(id);
      } catch (err) {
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

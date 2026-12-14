import { useState, useEffect, useCallback, useRef } from 'react';
import { pb, isOfflineMode, getActiveUserId } from '../lib/pocketbase';
import { readScopedJson, writeScopedJson } from '../lib/storage-scope';
import type { OfferRecord } from '../lib/pb-types';
import type { OfferPackage } from '../lib/thp-calculator';

export interface StoredOfferPackage extends OfferPackage {
  application?: string;
  status?: OfferRecord['status'];
}

const STORAGE_KEY = 'career_crm_offers';

function toOfferPackage(rec: OfferRecord): StoredOfferPackage {
  return {
    id: rec.id,
    application: rec.application || undefined,
    status: rec.status || 'Received',
    name: `${rec.company} - ${rec.position}`,
    company: rec.company,
    position: rec.position,
    placementType: rec.placementType || 'In-house',
    workMode: rec.workMode || 'Remote',
    baseSalary: Number(rec.baseSalary) || 0,
    fixedAllowance: Number(rec.fixedAllowance) || 0,
    onCallAllowance: Number(rec.onCallAllowance) || 0,
    shiftAllowance: Number(rec.shiftAllowance) || 0,
    wfhAllowance: Number(rec.wfhAllowance) || 0,
    thrMultiplier: rec.thrMultiplier ?? 1.0,
    bonusMonths: rec.bonusMonths ?? 0,
    hasBpjs: rec.hasBpjs ?? true,
    ptkpCategory: rec.ptkpCategory || 'TK/0',
    customTaxRatePercent: rec.customTaxRatePercent || undefined,
    monthlyCommuteCost: Number(rec.monthlyCommuteCost) || 0,
  };
}

function toOfferPayload(pkg: StoredOfferPackage) {
  return {
    application: pkg.application || '',
    company: pkg.company.trim() || 'Perusahaan Penawaran',
    position: pkg.position.trim() || 'Engineer',
    placementType: pkg.placementType,
    workMode: pkg.workMode,
    baseSalary: Math.max(0, Math.round(pkg.baseSalary || 0)),
    fixedAllowance: Math.max(0, Math.round(pkg.fixedAllowance || 0)),
    onCallAllowance: Math.max(0, Math.round(pkg.onCallAllowance || 0)),
    shiftAllowance: Math.max(0, Math.round(pkg.shiftAllowance || 0)),
    wfhAllowance: Math.max(0, Math.round(pkg.wfhAllowance || 0)),
    thrMultiplier: pkg.thrMultiplier ?? 1.0,
    bonusMonths: pkg.bonusMonths ?? 0,
    ptkpCategory: pkg.ptkpCategory,
    hasBpjs: pkg.hasBpjs,
    monthlyCommuteCost: Math.max(0, Math.round(pkg.monthlyCommuteCost || 0)),
    customTaxRatePercent: pkg.customTaxRatePercent ?? 0,
    status: pkg.status || 'Received',
  };
}

function loadLocalOffers(userId?: string | null): StoredOfferPackage[] {
  const parsed = readScopedJson<StoredOfferPackage[]>(STORAGE_KEY, [], undefined, userId);
  return Array.isArray(parsed) ? parsed : [];
}

let sharedOfferScope: string | null = null;
let sharedOffers: StoredOfferPackage[] = [];
let sharedOfferLoading = false;
let inFlightOfferFetch: Promise<void> | null = null;
const offerSubscribers = new Set<() => void>();

function notifyOfferSubscribers() {
  offerSubscribers.forEach((fn) => fn());
}

function ensureSharedOffers(userId?: string | null) {
  const scope = !isOfflineMode() && userId ? `user:${userId}` : 'guest';
  if (sharedOfferScope !== scope) {
    sharedOfferScope = scope;
    sharedOffers = loadLocalOffers(scope === 'guest' ? null : userId);
    sharedOfferLoading = false;
    inFlightOfferFetch = null;
  }
}

export function useOffers() {
  const userId = getActiveUserId();
  const [, setTick] = useState(0);
  const saveTimersRef = useRef<Record<string, number>>({});

  ensureSharedOffers(userId);

  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    offerSubscribers.add(bump);
    return () => {
      offerSubscribers.delete(bump);
    };
  }, []);

  const fetchOffers = useCallback(async () => {
    const activeUid = getActiveUserId();
    const scope = !isOfflineMode() && activeUid ? `user:${activeUid}` : 'guest';
    if (scope === 'guest' || !activeUid) {
      sharedOfferScope = 'guest';
      sharedOffers = loadLocalOffers(null);
      sharedOfferLoading = false;
      notifyOfferSubscribers();
      return;
    }
    if (inFlightOfferFetch) return inFlightOfferFetch;

    sharedOfferLoading = true;
    notifyOfferSubscribers();

    inFlightOfferFetch = (async () => {
      try {
        const records = await pb.collection<OfferRecord>('offers').getFullList({
          sort: 'created',
          requestKey: null,
        });
        if ((!isOfflineMode() && getActiveUserId() ? `user:${getActiveUserId()}` : 'guest') !== scope) {
          return;
        }
        const mapped = records.map(toOfferPackage);
        sharedOffers = mapped;
        writeScopedJson(STORAGE_KEY, mapped, undefined, activeUid);
      } catch (err) {
        console.warn('Could not load offers from PocketBase:', err);
        sharedOffers = loadLocalOffers(activeUid);
      } finally {
        sharedOfferLoading = false;
        inFlightOfferFetch = null;
        notifyOfferSubscribers();
      }
    })();

    return inFlightOfferFetch;
  }, []);

  useEffect(() => {
    ensureSharedOffers(userId);
    notifyOfferSubscribers();
    void fetchOffers();
    return () => {
      Object.values(saveTimersRef.current).forEach((t) => window.clearTimeout(t));
    };
  }, [userId, fetchOffers]);

  const addOffer = useCallback(async (pkg: Omit<StoredOfferPackage, 'id'>) => {
    const activeUid = getActiveUserId();
    const tempId = `offer-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const localPkg: StoredOfferPackage = { ...pkg, id: tempId };
    sharedOffers = [...sharedOffers, localPkg];
    writeScopedJson(STORAGE_KEY, sharedOffers, undefined, activeUid);
    notifyOfferSubscribers();

    if (!isOfflineMode() && activeUid) {
      try {
        const created = await pb.collection<OfferRecord>('offers').create({
          ...toOfferPayload(localPkg),
          owner: activeUid,
        });
        const syncedPkg = toOfferPackage(created);
        sharedOffers = sharedOffers.map((o) => (o.id === tempId ? syncedPkg : o));
        writeScopedJson(STORAGE_KEY, sharedOffers, undefined, activeUid);
        notifyOfferSubscribers();
        return syncedPkg;
      } catch (err) {
        console.error('Failed to save offer to PocketBase:', err);
      }
    }
    return localPkg;
  }, []);

  const updateOffer = useCallback((id: string, updates: Partial<StoredOfferPackage>) => {
    const activeUid = getActiveUserId();
    sharedOffers = sharedOffers.map((o) => (o.id === id ? { ...o, ...updates } : o));
    writeScopedJson(STORAGE_KEY, sharedOffers, undefined, activeUid);
    notifyOfferSubscribers();

    if (!isOfflineMode() && activeUid && !id.startsWith('offer-')) {
      if (saveTimersRef.current[id]) {
        window.clearTimeout(saveTimersRef.current[id]);
      }
      saveTimersRef.current[id] = window.setTimeout(async () => {
        const latest = sharedOffers.find((o) => o.id === id);
        if (!latest) return;
        try {
          await pb.collection<OfferRecord>('offers').update(id, toOfferPayload(latest));
        } catch (err) {
          console.error('Failed to update offer in PocketBase:', err);
        }
      }, 450);
    }
  }, []);

  const removeOffer = useCallback(async (id: string) => {
    const activeUid = getActiveUserId();
    if (saveTimersRef.current[id]) {
      window.clearTimeout(saveTimersRef.current[id]);
      delete saveTimersRef.current[id];
    }
    sharedOffers = sharedOffers.filter((o) => o.id !== id);
    writeScopedJson(STORAGE_KEY, sharedOffers, undefined, activeUid);
    notifyOfferSubscribers();

    if (!isOfflineMode() && activeUid && !id.startsWith('offer-')) {
      try {
        await pb.collection('offers').delete(id);
      } catch (err) {
        console.error('Failed to delete offer from PocketBase:', err);
      }
    }
  }, []);

  return {
    offers: sharedOffers,
    loading: sharedOfferLoading,
    addOffer,
    updateOffer,
    removeOffer,
    reload: fetchOffers,
  };
}

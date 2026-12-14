import type { Application, Status } from '../lib/pb-types';

export const STATUS_RANKS: Record<Status, number> = {
  Wishlist: 0,
  Applied: 1,
  Viewed: 2,
  Screening: 3,
  Interview: 4,
  Offer: 5,
  Rejected: 90,
  Ghosted: 95,
};

/**
 * Enforces monotonic state hierarchy (Wishlist < Applied < Viewed < Screening < Interview < Offer)
 * and prevents invalid Offer -> Rejected transitions (ADR-0002).
 */
export function validateStatusTransition(
  currentStatus: Status,
  nextStatus: Status
): string | null {
  if (currentStatus === nextStatus) return null;
  const curRank = STATUS_RANKS[currentStatus] ?? 0;
  const newRank = STATUS_RANKS[nextStatus] ?? 0;
  const isTerminal = nextStatus === 'Rejected' || nextStatus === 'Ghosted';
  const isCurrentTerminal = currentStatus === 'Rejected' || currentStatus === 'Ghosted';

  if (!isTerminal && !isCurrentTerminal && newRank < curRank) {
    return `Regresi status ditolak: Tidak dapat menurunkan tahapan dari "${currentStatus}" ke "${nextStatus}". Hierarki kemajuan bersifat monoton demi integritas funnel (ADR-0002).`;
  }

  if (currentStatus === 'Offer' && nextStatus === 'Rejected') {
    return 'Inkonsistensi status: Posisi yang telah mencapai status "Offer" tidak dapat diubah menjadi "Rejected" (ADR-0002).';
  }

  return null;
}

export type RealtimeAction = 'create' | 'update' | 'delete' | string;

export function applyRealtimeApplicationEvent(
  current: Application[],
  action: RealtimeAction,
  record: Application
): Application[] {
  if (action === 'create') {
    if (current.some((x) => x.id === record.id)) return current;
    return [record, ...current];
  }
  if (action === 'update') {
    return current.map((x) => (x.id === record.id ? record : x));
  }
  if (action === 'delete') {
    return current.filter((x) => x.id !== record.id);
  }
  return current;
}

export interface PageableCollection<T> {
  getList(
    page: number,
    perPage: number,
    options?: { sort?: string }
  ): Promise<{ totalPages: number; items: T[] }>;
}

/**
 * Fetches pages sequentially so large histories never fire parallel bursts against PocketBase.
 */
export async function fetchAllApplicationsSequentially<T>(
  collection: PageableCollection<T>,
  pageSize = 200,
  isCancelled: () => boolean = () => false
): Promise<T[]> {
  const first = await collection.getList(1, pageSize, { sort: '-created' });
  const items = [...first.items];
  if (first.totalPages <= 1) return items;

  for (let page = 2; page <= first.totalPages; page++) {
    if (isCancelled()) return items;
    const next = await collection.getList(page, pageSize, { sort: '-created' });
    items.push(...next.items);
  }
  return items;
}

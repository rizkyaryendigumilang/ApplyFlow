import type { Application } from '../lib/pb-types';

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

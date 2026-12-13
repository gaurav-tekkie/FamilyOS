export function syncVisibleCache<T extends { id: string }>(cached: T[], visible: T[]): T[] {
  const allowed = new Set(visible.map((item) => item.id));
  const kept = cached.filter((item) => allowed.has(item.id));
  const known = new Set(kept.map((item) => item.id));
  return [...kept, ...visible.filter((item) => !known.has(item.id))];
}

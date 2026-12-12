import type { Look } from './thumbnails';

/** A short name for one picture, the same however the look's fields are ordered. */
export function thumbKey(look: Look): string {
  const text = JSON.stringify(look, (_, value: unknown) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)))
      : value,
  );
  // FNV-1a, twice with different starts, so two looks do not share a file.
  const hash = (seed: number) => {
    let h = seed;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36);
  };
  return hash(2166136261) + hash(84696351);
}

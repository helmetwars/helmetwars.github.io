/** Your progress and settings as one line of text, to carry to another browser or device. */

const KEYS = ['helmet-wars.profile', 'helmet-wars.settings'] as const;
const MARK = 'HW1';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** A short fingerprint, to catch a code that was cut off or mistyped. It is not protection against editing. */
function checksum(text: string): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(36);
}

export function makeSaveCode(store: Store = localStorage): string {
  const data = JSON.stringify(Object.fromEntries(KEYS.map((key) => [key, store.getItem(key)])));
  const body = btoa(String.fromCharCode(...new TextEncoder().encode(data)));
  return `${MARK}.${checksum(body)}.${body}`;
}

/** The saved entries a code holds, or null when it is not a whole, readable save code. */
export function readSaveCode(code: string): Record<string, string> | null {
  const [mark, sum, body] = code.replace(/\s/g, '').split('.');
  if (mark !== MARK || !sum || !body || checksum(body) !== sum) return null;
  try {
    const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(body), (c) => c.charCodeAt(0)))) as Record<string, unknown>;
    const found: Record<string, string> = {};
    for (const key of KEYS) {
      const value = data[key];
      if (typeof value === 'string' && JSON.parse(value) && typeof JSON.parse(value) === 'object') found[key] = value;
    }
    return Object.keys(found).length ? found : null;
  } catch {
    return null;
  }
}

export function loadSaveCode(entries: Record<string, string>, store: Store = localStorage): void {
  for (const [key, value] of Object.entries(entries)) store.setItem(key, value);
}

import { describe, expect, it } from 'vitest';
import { loadSaveCode, makeSaveCode, readSaveCode } from '../client/src/game/core/saveCode';

const store = (start: Record<string, string> = {}) => {
  const data = new Map(Object.entries(start));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};
const saved = { 'helmet-wars.profile': JSON.stringify({ day: 'Sat', note: 'Ünï 🚀' }), 'helmet-wars.settings': JSON.stringify({ name: 'Ada' }) };

describe('save codes', () => {
  it('carries progress and settings to another browser', () => {
    const other = store();
    loadSaveCode(readSaveCode(makeSaveCode(store(saved)))!, other);
    expect(other.getItem('helmet-wars.profile')).toBe(saved['helmet-wars.profile']);
    expect(other.getItem('helmet-wars.settings')).toBe(saved['helmet-wars.settings']);
  });

  it('refuses a code that is cut off, changed or not a code', () => {
    const code = makeSaveCode(store(saved));
    expect(readSaveCode(code.slice(0, -4))).toBeNull();
    expect(readSaveCode(`${code}AAAA`)).toBeNull();
    expect(readSaveCode('hello')).toBeNull();
    expect(readSaveCode('')).toBeNull();
  });
});

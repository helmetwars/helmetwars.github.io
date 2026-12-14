import { describe, expect, it } from 'vitest';
import { FREE_FOR_ALL, Match, SCRAPYARD } from '../shared';

function duel() {
  const match = new Match(SCRAPYARD, { ...FREE_FOR_ALL, scoreLimit: 999 }, 3);
  const a = match.addPlayer('a', 'A');
  const b = match.addPlayer('b', 'B');
  for (const p of [a, b]) {
    p.alive = true;
    p.health = 100;
    p.protection = 0;
  }
  return { match, a, b };
}

describe('damage dealt and taken', () => {
  it('counts what one player lands on the other, on both sides', () => {
    const { match, a, b } = duel();
    match.damage('a', 'b', 30);
    expect([a.damageDealt, a.damageTaken, b.damageDealt, b.damageTaken]).toEqual([30, 0, 0, 30]);
  });

  it('counts only what was really taken, not more than the health left', () => {
    const { match, a, b } = duel();
    b.health = 10;
    match.damage('a', 'b', 50);
    expect([a.damageDealt, b.damageTaken]).toEqual([10, 10]);
  });

  it('does not count hurting yourself as damage dealt', () => {
    const { match, a } = duel();
    match.damage('a', 'a', 20);
    expect([a.damageDealt, a.damageTaken]).toEqual([0, 20]);
  });

  it('does not count damage a shield or protection blocked', () => {
    const { match, a, b } = duel();
    b.protection = 5;
    match.damage('a', 'b', 30);
    expect([a.damageDealt, b.damageTaken]).toEqual([0, 0]);
  });
});

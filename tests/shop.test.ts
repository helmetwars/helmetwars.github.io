import { describe, expect, it } from 'vitest';
import {
  COSMETICS,
  HELMET_IDS,
  LOADOUT_OPTIONS,
  PASS_REWARDS,
  PREMIUM,
  PREMIUM_REWARDS,
  SEASON,
  SEASONS,
  startSeason,
  BUNDLES,
  buyPremium,
  WEAPONS,
  buy,
  buyBundle,
  claimGift,
  exchange,
  EXCHANGES,
  claimLevel,
  claimQuest,
  cleanLoadout,
  cosmetic,
  createWallet,
  hitsToKill,
  payActivity,
  owns,
  RARITIES,
  RARITY_ORDER,
} from '../shared';

describe('shop and pass', () => {
  it('lists unique items that point at real things', () => {
    expect(new Set(COSMETICS.map((c) => c.id)).size).toBe(COSMETICS.length);
    expect([PASS_REWARDS.length, PREMIUM_REWARDS.length]).toEqual([25, 25]);
    for (const id of [...PREMIUM.instant, ...BUNDLES.flatMap((b) => b.items)]) expect(cosmetic(id), id).toBeDefined();
    for (const reward of [...PASS_REWARDS, ...PREMIUM_REWARDS]) if (reward.kind === 'item') expect(cosmetic(reward.id), reward.id).toBeDefined();
    for (const id of HELMET_IDS) expect(cosmetic(`helmet:${id}`), id).toBeDefined();
  });

  it('starts you with five helmets, four tools and little else', () => {
    const w = createWallet();
    expect(COSMETICS.filter((c) => owns(w, c.id)).map((c) => c.id)).toEqual([
      'helmet:striker', 'helmet:titan', 'helmet:phantom', 'helmet:volt', 'helmet:jet', 'skin:classic-orange', 'emote:nod', 'tool:wrench', 'tool:pickaxe', 'tool:axe', 'tool:crowbar', 'tracer:default', 'finisher:default',
    ]);
  });

  it('sells an item once, only if you can pay', () => {
    const w = createWallet();
    expect(buy(w, 'helmet:viking')).toBe(false);
    expect(w.coins).toBe(600);
    expect(buy(w, 'wrap:hazard')).toBe(true);
    expect(w.coins).toBe(250);
    expect(buy(w, 'wrap:hazard')).toBe(false);
    expect(buy(w, 'skin:season-chrome')).toBe(false);
    expect(buy(w, 'nonsense')).toBe(false);
  });

  it('pays each pass level and quest once, when earned', () => {
    const w = createWallet();
    expect(claimLevel(w, 2, 1)).toBe(false);
    expect(claimLevel(w, 1, 1)).toBe(true);
    expect(claimLevel(w, 1, 5)).toBe(false);
    expect(w.coins).toBe(700);
    const today = { matches: 3, eliminations: 4, wins: 0, broken: 0, pickups: 0, rides: 0 };
    expect(claimQuest(w, 'eliminations', today, 'Mon')).toBe(false);
    expect(claimQuest(w, 'matches', today, 'Mon')).toBe(true);
    expect(claimQuest(w, 'matches', today, 'Mon')).toBe(false);
    expect(claimQuest(w, 'matches', today, 'Tue')).toBe(true);
  });

  it('pays coins for things done in practice', () => {
    const w = createWallet();
    payActivity(w, 'broken', 3);
    payActivity(w, 'rides');
    expect(w.coins).toBe(618);
  });

  it('sells a bundle once', () => {
    const w = createWallet();
    expect(buyBundle(w, 'bundle:cyber')).toBe(false);
    w.gems = 820;
    expect(buyBundle(w, 'bundle:cyber')).toBe(true);
    expect([owns(w, 'skin:neon-racer'), owns(w, 'wrap:neon'), w.gems]).toEqual([true, true, 20]);
    expect(buyBundle(w, 'bundle:cyber')).toBe(false);
  });

  it('unlocks premium once, with its instant rewards, before paying its track', () => {
    const w = createWallet();
    expect(claimLevel(w, 1, 25, 'premium')).toBe(false);
    expect(buyPremium(w)).toBe(false);
    w.gems = PREMIUM.price.amount;
    expect(buyPremium(w)).toBe(true);
    expect(buyPremium(w)).toBe(false);
    expect(w.gems).toBe(0);
    for (const id of PREMIUM.instant) expect(owns(w, id), id).toBe(true);
    expect(claimLevel(w, 1, 25, 'premium')).toBe(true);
    expect(claimLevel(w, 1, 25, 'premium')).toBe(false);
    expect(claimLevel(w, 1, 25, 'free')).toBe(true);
  });
});

describe('coins and gems', () => {
  it('swaps them only if you can pay, never at a profit', () => {
    const w = createWallet();
    expect(exchange(w, 'gems-small')).toBe(false);
    w.coins = 1000;
    expect(exchange(w, 'gems-small')).toBe(true);
    expect([w.coins, w.gems]).toEqual([0, 150]);
    // The best rate each way still loses on the round trip.
    const rate = (pay: string) => Math.max(...EXCHANGES.filter((e) => e.pay.currency === pay).map((e) => e.get.amount / e.pay.amount));
    // Break-even at best (100 gems per 1000 coins): no profit, but no free gems either.
    expect(rate('coins') * rate('gems')).toBeLessThanOrEqual(1);
  });

  it('gives the daily gift once a day', () => {
    const w = createWallet();
    expect(claimGift(w, 'Mon')).toBe(true);
    expect(claimGift(w, 'Mon')).toBe(false);
    expect(claimGift(w, 'Tue')).toBe(true);
    expect([w.coins, w.gems]).toEqual([900, 80]);
  });
});

describe('loadouts', () => {
  it('offers thirteen primaries (with the two RPGs) and four sidearms, every one a real weapon', () => {
    expect(LOADOUT_OPTIONS.map((o) => o.length)).toEqual([13, 4]);
    expect(Object.keys(WEAPONS)).toHaveLength(17);
    // The RPGs (rocket, cluster) fire projectiles, so they have no hits-to-kill.
    expect(LOADOUT_OPTIONS.flat().filter((id) => WEAPONS[id].category !== 'rpg').map((id) => hitsToKill(WEAPONS[id]))).toEqual([9, 13, 2, 2, 8, 9, 10, 4, 10, 4, 15, 4, 3, 2, 8]);
  });

  it('repairs a loadout that does not fit', () => {
    expect(cleanLoadout(['zipper', 'longshot'])).toEqual(['zipper', 'sidekick']);
    expect(cleanLoadout([7])).toEqual(['ripper', 'sidekick']);
  });
});

describe('rarity ladder', () => {
  it('ranks everything on sale by its price', () => {
    for (const item of COSMETICS) {
      if (!item.price) continue;
      const value = item.price.currency === 'gems' ? item.price.amount * 5 : item.price.amount;
      for (const other of COSMETICS) {
        if (!other.price) continue;
        const worth = other.price.currency === 'gems' ? other.price.amount * 5 : other.price.amount;
        if (worth > value) expect(RARITY_ORDER.indexOf(other.rarity)).toBeGreaterThanOrEqual(RARITY_ORDER.indexOf(item.rarity));
      }
    }
  });

  it('has something to buy in every tier', () => {
    for (const tier of RARITY_ORDER) expect(COSMETICS.some((c) => c.price && c.rarity === tier)).toBe(true);
  });

  it('holds back rarer items until the level is reached', () => {
    const item = COSMETICS.find((c) => c.price && c.rarity === 'mythic')!;
    const wallet = createWallet();
    wallet.coins = wallet.gems = 1_000_000;
    expect(buy(wallet, item.id, RARITIES.mythic.level - 1)).toBe(false);
    expect(wallet.gems).toBe(1_000_000);
    expect(buy(wallet, item.id, RARITIES.mythic.level)).toBe(true);
  });
});

describe('emotes', () => {
  it('each say a different short line', () => {
    const lines = COSMETICS.filter((c) => c.type === 'emote').map((c) => c.name);
    expect(new Set(lines).size).toBe(lines.length);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(14);
  });
});

describe('seasons', () => {
  it('files the old season away, collecting what was earned and not yet taken', () => {
    const w = createWallet();
    w.season = 1;
    w.claimedLevels = [1];
    const coins = w.coins;
    // Tier 5 of Season 1's free track is XP.
    expect(startSeason(w, 5)).toBe(250);
    expect(w.season).toBe(SEASON.number);
    expect(w.past).toEqual([{ season: 1, claimedLevels: [1, 2, 3, 4, 5], premium: false, claimedPremium: [] }]);
    expect([w.claimedLevels, w.claimedPremium, w.premium]).toEqual([[], [], false]);
    // Tier 1 was taken already, so only tier 3 pays coins now.
    expect(w.coins).toBe(coins + 100);
    expect(owns(w, 'skin:rust-bucket')).toBe(true);
    expect(startSeason(w, 25)).toBe(0);
    expect(w.past).toHaveLength(1);
  });

  it('gives every season 25 tiers a track, all of them real', () => {
    for (const season of SEASONS) {
      expect([season.free.length, season.premium.length]).toEqual([25, 25]);
      for (const reward of [...season.free, ...season.premium]) if (reward.kind === 'item') expect(cosmetic(reward.id), reward.id).toBeDefined();
      for (const id of season.instant) expect(cosmetic(id), id).toBeDefined();
    }
  });
});

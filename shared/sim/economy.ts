import { ACTIVITY_PAY, BUNDLES, RARITIES, DAILY_GIFT, EXCHANGES, PASS_REWARDS, PREMIUM, PREMIUM_REWARDS, QUESTS, SEASON, SEASONS, WELCOME_GIFT, cosmetic, type Activity, type Reward } from '../game-config/cosmetics';

/**
 * Ownership rules. In the offline prototype the browser keeps the wallet; the online game must
 * run these same rules on the server and never accept a balance or an item from a client.
 */
export interface Wallet {
  coins: number;
  gems: number;
  /** Cosmetic ids gained; the five starting helmets are always owned. */
  owned: string[];
  /** The season `claimedLevels`, `premium` and `claimedPremium` belong to. */
  season: number;
  /** What was collected in seasons that have ended. */
  past: PastSeason[];
  /** Pass levels already collected. */
  claimedLevels: number[];
  /** Whether the premium track is unlocked, and which of its levels are collected. */
  premium: boolean;
  claimedPremium: number[];
  /** Quest ids collected on `questDay`. */
  questDay: string;
  claimedQuests: string[];
  /** The day the free gift was last collected. */
  giftDay: string;
}

export interface PastSeason {
  season: number;
  claimedLevels: number[];
  premium: boolean;
  claimedPremium: number[];
}

export const createWallet = (): Wallet => ({ ...WELCOME_GIFT, owned: [], season: SEASON.number, past: [], claimedLevels: [], premium: false, claimedPremium: [], questDay: '', claimedQuests: [], giftDay: '' });

export function owns(w: Wallet, id: string): boolean {
  const item = cosmetic(id);
  if (!item) return false;
  // Starting helmets have no price and are not pass rewards.
  const rewarded = SEASONS.flatMap((s) => [...s.free, ...s.premium]).some((r) => r.kind === 'item' && r.id === id);
  const starter = item.type === 'helmet' && !item.price && !rewarded;
  return starter || !!item.free || w.owned.includes(id);
}

/** Spends the price and adds the item. False, changing nothing, if not allowed. */
export function buy(w: Wallet, id: string, level = Infinity): boolean {
  const item = cosmetic(id);
  const price = item?.price;
  if (!item || !price || owns(w, id) || w[price.currency] < price.amount || level < RARITIES[item.rarity].level) return false;
  w[price.currency] -= price.amount;
  w.owned.push(id);
  return true;
}

/** Buys every item of a bundle you do not yet own, for the bundle's price. */
/** The level a bundle opens at: that of its rarest item. */
export const bundleLevel = (items: readonly string[]) => Math.max(...items.map((i) => RARITIES[cosmetic(i)!.rarity].level));

export function buyBundle(w: Wallet, id: string, level = Infinity): boolean {
  const bundle = BUNDLES.find((b) => b.id === id);
  if (!bundle || level < bundleLevel(bundle.items)) return false;
  const missing = bundle.items.filter((item) => !owns(w, item));
  if (!missing.length || w[bundle.price.currency] < bundle.price.amount) return false;
  w[bundle.price.currency] -= bundle.price.amount;
  w.owned.push(...missing);
  return true;
}

/** An item already owned turns into coins instead. */
export const DUPLICATE_COINS = 300;

/** XP rewards are counted by whoever keeps the level, so the wallet ignores them. */
function grant(w: Wallet, reward: Reward): void {
  if (reward.kind === 'xp') return;
  if (reward.kind !== 'item') w[reward.kind] += reward.amount;
  else if (owns(w, reward.id)) w.coins += DUPLICATE_COINS;
  else w.owned.push(reward.id);
}

export type Track = 'free' | 'premium';

/** Collects a pass reward once the level is reached. Levels count from 1. */
export function claimLevel(w: Wallet, level: number, reached: number, track: Track = 'free'): boolean {
  const reward = (track === 'free' ? PASS_REWARDS : PREMIUM_REWARDS)[level - 1];
  const claimed = track === 'free' ? w.claimedLevels : w.claimedPremium;
  if (!reward || level > reached || claimed.includes(level) || (track === 'premium' && !w.premium)) return false;
  claimed.push(level);
  grant(w, reward);
  return true;
}

/**
 * Closes the wallet's season when a newer one is running: anything earned but not yet collected is
 * collected for you, the season is filed away, and the pass starts empty. `reached` is the tier
 * reached in the season being closed. Returns the XP its collected rewards were worth.
 */
export function startSeason(w: Wallet, reached: number): number {
  const old = SEASONS.find((s) => s.number === w.season);
  if (w.season >= SEASON.number || !old) return 0;
  let xp = 0;
  const collect = (rewards: readonly Reward[], claimed: number[]) => {
    for (let level = 1; level <= Math.min(reached, rewards.length); level++) {
      if (claimed.includes(level)) continue;
      const reward = rewards[level - 1]!;
      claimed.push(level);
      grant(w, reward);
      if (reward.kind === 'xp') xp += reward.amount;
    }
  };
  collect(old.free, w.claimedLevels);
  if (w.premium) collect(old.premium, w.claimedPremium);
  w.past.push({ season: old.number, claimedLevels: w.claimedLevels, premium: w.premium, claimedPremium: w.claimedPremium });
  Object.assign(w, { season: SEASON.number, claimedLevels: [], premium: false, claimedPremium: [] });
  return xp;
}

/** Unlocks the premium track and hands over its instant rewards. */
export function buyPremium(w: Wallet): boolean {
  const { price } = PREMIUM;
  if (w.premium || w[price.currency] < price.amount) return false;
  w[price.currency] -= price.amount;
  w.premium = true;
  for (const id of PREMIUM.instant) grant(w, { kind: 'item', id });
  return true;
}

export const questClaimed = (w: Wallet, quest: Activity, day: string) => w.questDay === day && w.claimedQuests.includes(quest);

export function claimQuest(w: Wallet, id: Activity, today: Record<Activity, number>, day: string): boolean {
  const quest = QUESTS.find((q) => q.id === id);
  if (!quest || today[id] < quest.goal || questClaimed(w, id, day)) return false;
  if (w.questDay !== day) {
    w.questDay = day;
    w.claimedQuests = [];
  }
  w.claimedQuests.push(id);
  grant(w, quest.reward);
  return true;
}

/** Pays the coins for something done. */
export function payActivity(w: Wallet, activity: Activity, count = 1): void {
  w.coins += ACTIVITY_PAY[activity].coins * count;
}

/** Swaps one currency for the other. */
export function exchange(w: Wallet, id: string): boolean {
  const offer = EXCHANGES.find((e) => e.id === id);
  if (!offer || w[offer.pay.currency] < offer.pay.amount) return false;
  w[offer.pay.currency] -= offer.pay.amount;
  w[offer.get.currency] += offer.get.amount;
  return true;
}

export function claimGift(w: Wallet, day: string): boolean {
  if (w.giftDay === day) return false;
  w.giftDay = day;
  w.coins += DAILY_GIFT.coins;
  w.gems += DAILY_GIFT.gems;
  return true;
}

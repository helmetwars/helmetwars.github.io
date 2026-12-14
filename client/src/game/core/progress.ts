import {
  ACTIVITY_PAY,
  type MapId,
  PASS_REWARDS,
  PREMIUM,
  PREMIUM_REWARDS,
  XP_PER_LEVEL,
  buy,
  buyBundle,
  buyPremium,
  claimGift,
  exchange,
  claimLevel,
  claimQuest,
  createWallet,
  payActivity,
  type Activity,
  type ModeId,
  type Track,
  type Wallet,
  type WeaponId,
  SEASON,
  startSeason,
} from '@helmet-wars/shared';
import type { MatchResult } from './Game';

export interface MatchRecord {
  at: number;
  mode: ModeId;
  /** Absent in records from before there was a second map. */
  map?: MapId;
  won: boolean;
  kills: number;
  deaths: number;
}

/**
 * Your record and cosmetics, kept in this browser only. The online game will have to keep its own
 * on the server; nothing here may ever be trusted by it.
 */
export interface Profile {
  wallet: Wallet;
  totals: Record<Activity, number>;
  /** Local date the daily counts belong to. */
  day: string;
  daily: Record<Activity, number>;
  combat: {
    deaths: number;
    shots: number;
    hits: number;
    weaponKills: Partial<Record<WeaponId, number>>;
    bestStreak: number;
    winStreak: number;
    bestWinStreak: number;
    /** Best share of shots on target in one finished match. */
    bestAccuracy: number;
  };
  /** XP beyond what activities give: pass rewards and the premium bonus. */
  bonusXp: number;
  /** Your total XP when the season you are in began: pass tiers are counted from there. */
  seasonStart: number;
  /** When a daily reward was last taken, so a clock set back cannot take it again. */
  claimedAt: number;
  /** Newest first. */
  history: MatchRecord[];
}

const KEY = 'helmet-wars.profile';
export const today = () => new Date().toDateString();
const none = () => Object.fromEntries(Object.keys(ACTIVITY_PAY).map((a) => [a, 0])) as Record<Activity, number>;
const fresh = (): Profile => ({
  wallet: createWallet(),
  totals: none(),
  day: today(),
  daily: none(),
  combat: { deaths: 0, shots: 0, hits: 0, weaponKills: {}, bestStreak: 0, winStreak: 0, bestWinStreak: 0, bestAccuracy: 0 },
  history: [],
  bonusXp: 0,
  seasonStart: 0,
  claimedAt: 0,
});

export function loadProfile(): Profile {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Profile>;
    const base = fresh();
    const profile: Profile = {
      wallet: { ...base.wallet, ...saved.wallet },
      totals: { ...base.totals, ...saved.totals },
      day: saved.day ?? base.day,
      daily: { ...base.daily, ...saved.daily },
      combat: { ...base.combat, ...saved.combat },
      history: Array.isArray(saved.history) ? saved.history : [],
      bonusXp: Number(saved.bonusXp) || 0,
      seasonStart: Number(saved.seasonStart) || 0,
      claimedAt: Number(saved.claimedAt) || 0,
    };
    // A save from before seasons were numbered is a Season 1 save.
    if (saved.wallet) profile.wallet.season = saved.wallet.season ?? 1;
    if (profile.wallet.season < SEASON.number) {
      // XP rewards of the old season count before the new one starts.
      profile.bonusXp += startSeason(profile.wallet, levelOf(profile).level);
      profile.seasonStart = xpOf(profile);
      localStorage.setItem(KEY, JSON.stringify(profile));
    }
    // Daily counts start over each day.
    if (profile.day !== today()) Object.assign(profile, { day: today(), daily: none() });
    return profile;
  } catch {
    return fresh();
  }
}

/** Applies a change to the saved profile and returns the new one. */
function update(change: (p: Profile) => void): Profile {
  const profile = loadProfile();
  change(profile);
  try {
    localStorage.setItem(KEY, JSON.stringify(profile));
  } catch {
    // Storage can be unavailable; progress then lasts until the page closes.
  }
  return profile;
}

function count(p: Profile, activity: Activity, amount = 1): void {
  p.totals[activity] += amount;
  p.daily[activity] += amount;
  payActivity(p.wallet, activity, amount);
  if (p.wallet.premium) p.bonusXp += Math.round(ACTIVITY_PAY[activity].xp * amount * PREMIUM.xpBonus);
}

export const recordActivity = (activity: Activity) => update((p) => count(p, activity));

export const recordResult = (result: MatchResult) =>
  update((p) => {
    count(p, 'eliminations', result.kills);
    const c = p.combat;
    c.deaths += result.deaths;
    c.shots += result.shots;
    c.hits += result.hits;
    c.bestStreak = Math.max(c.bestStreak, result.bestStreak);
    for (const [weapon, kills] of Object.entries(result.weaponKills) as [WeaponId, number][]) {
      c.weaponKills[weapon] = (c.weaponKills[weapon] ?? 0) + kills;
    }
    // Leaving early keeps your eliminations but does not count as a match.
    if (!result.finished) return;
    count(p, 'matches');
    if (result.won) count(p, 'wins');
    c.winStreak = result.won ? c.winStreak + 1 : 0;
    c.bestWinStreak = Math.max(c.bestWinStreak, c.winStreak);
    if (result.shots >= 20) c.bestAccuracy = Math.max(c.bestAccuracy, result.hits / result.shots);
    p.history = [{ at: Date.now(), mode: result.mode, map: result.map, won: result.won, kills: result.kills, deaths: result.deaths }, ...p.history].slice(0, 12);
  });

/** Buys an item or bundle if you can; true if it went through. */
export function buyItem(id: string): boolean {
  let bought = false;
  update((p) => {
    bought = id.startsWith('bundle:') ? buyBundle(p.wallet, id, levelOf(p).level) : buy(p.wallet, id, levelOf(p).level);
  });
  return bought;
}

/** Gives an item for free, as a redeem code does. Nothing already owned is given twice. */
export const grantItem = (id: string) =>
  update((p) => {
    if (!p.wallet.owned.includes(id)) p.wallet.owned.push(id);
  });

export const claimPass = (level: number, track: Track) =>
  update((p) => {
    if (!claimLevel(p.wallet, level, tierOf(p).level, track)) return;
    const reward = (track === 'free' ? PASS_REWARDS : PREMIUM_REWARDS)[level - 1]!;
    if (reward.kind === 'xp') p.bonusXp += reward.amount;
  });
export const exchangeCurrency = (id: string) => update((p) => void exchange(p.wallet, id));
/** Room for a clock that is corrected by a few minutes. */
const CLOCK_SLACK_MS = 10 * 60_000;

/** Takes a daily reward, unless the clock has been turned back since the last one. */
function daily(p: Profile, take: () => boolean): void {
  const now = Date.now();
  if (now < p.claimedAt - CLOCK_SLACK_MS) return;
  if (take()) p.claimedAt = now;
}

export const claimDailyGift = () => update((p) => daily(p, () => claimGift(p.wallet, p.day)));
export const unlockPremium = () => update((p) => void buyPremium(p.wallet));
export const claimDaily = (id: Activity) => update((p) => daily(p, () => claimQuest(p.wallet, id, p.daily, p.day)));

const xpOf = (p: Profile) => (Object.keys(ACTIVITY_PAY) as Activity[]).reduce((sum, a) => sum + p.totals[a] * ACTIVITY_PAY[a].xp, 0) + p.bonusXp;

const levelFor = (total: number) => ({ level: 1 + Math.floor(total / XP_PER_LEVEL), xp: total % XP_PER_LEVEL });

/** Your player level, over everything you have ever done. */
export const levelOf = (p: Profile): { level: number; xp: number } => levelFor(xpOf(p));

/** Your battle pass tier: counted from the start of this season. */
export const tierOf = (p: Profile): { level: number; xp: number } => levelFor(Math.max(0, xpOf(p) - p.seasonStart));

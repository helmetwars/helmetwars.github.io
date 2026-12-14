import { PASS_REWARDS, PREMIUM, PREMIUM_REWARDS, SEASON, SEASONS, XP_PER_LEVEL, cosmetic, type PastSeason, type Reward, type Track } from '@helmet-wars/shared';
import { useState } from 'react';
import { claimPass, tierOf, unlockPremium } from '../../game/core/progress';
import { Icon } from '../icons';
import { Bar, Currency, ItemArt, Picture, RewardArt, canAfford, rewardName, type MenuProps } from './common';

/** What a reward cell says under its picture. */
const amount = (reward: Reward) => (reward.kind === 'item' ? (cosmetic(reward.id)!.type === 'emote' ? 'Emote' : '') : reward.kind === 'xp' ? `+${reward.amount}` : reward.amount.toLocaleString('en'));

/** What you took home from a season that has ended: items first, then the currency it added up to. */
function Claimed({ past }: { past: PastSeason }) {
  const season = SEASONS.find((s) => s.number === past.season);
  if (!season) return null;
  const rewards = [
    ...past.claimedLevels.map((n) => season.free[n - 1]!),
    ...past.claimedPremium.map((n) => season.premium[n - 1]!),
  ];
  const items = [...new Set([...(past.premium ? season.instant : []), ...rewards.flatMap((r) => (r.kind === 'item' ? [r.id] : []))])];
  const total = (kind: 'coins' | 'gems') => rewards.reduce((sum, r) => sum + (r.kind === kind ? r.amount : 0), 0);
  return (
    <div className="past-season">
      <h3 className="display">
        <Icon name="check" /> Claimed from Season {season.number} <em>{season.name}</em>
        <span>
          {rewards.length} rewards · <Currency kind="coins" /> {total('coins').toLocaleString('en')} · <Currency kind="gems" /> {total('gems').toLocaleString('en')}
        </span>
      </h3>
      <div>
        {items.map((id) => (
          <span key={id} title={cosmetic(id)!.name}>
            <ItemArt item={cosmetic(id)!} />
            <small>{cosmetic(id)!.name}</small>
          </span>
        ))}
        {!items.length && <p>No items yet: just the currency above.</p>}
      </div>
    </div>
  );
}

export function PassPage({ profile, refresh, open }: MenuProps) {
  const { level, xp } = tierOf(profile);
  const { wallet } = profile;
  const [confirm, setConfirm] = useState(false);
  const affordable = canAfford(wallet, PREMIUM.price);

  const tracks: { id: Track; rewards: readonly Reward[]; claimed: number[]; open: boolean }[] = [
    { id: 'free', rewards: PASS_REWARDS, claimed: wallet.claimedLevels, open: true },
    { id: 'premium', rewards: PREMIUM_REWARDS, claimed: wallet.claimedPremium, open: wallet.premium },
  ];
  const waiting = tracks.flatMap((t) =>
    t.open ? t.rewards.map((_, i) => i + 1).filter((n) => n <= level && !t.claimed.includes(n)).map((n) => [n, t.id] as const) : [],
  );
  const claim = (list: (readonly [number, Track])[]) => {
    list.forEach(([n, track]) => claimPass(n, track));
    refresh();
  };
  const upgrade = () => {
    if (!confirm) return setConfirm(true);
    unlockPremium();
    setConfirm(false);
    refresh();
  };
  const price = (
    <>
      <Currency kind={PREMIUM.price.currency} /> {PREMIUM.price.amount}
    </>
  );

  return (
    <>
      <div className="season-banner">
        <div className="season-title">
          <Icon name="ticket" />
          <div>
            <h2 className="display">Season {SEASON.number}</h2>
            <h1 className="display">Battle pass</h1>
            <p className="display">{SEASON.name}</p>
            <span>
              <Icon name="clock" /> No end date yet
            </span>
          </div>
        </div>
        <div className="rival blue">
          <Picture look={{ helmet: 'volt', holding: 'stinger', turn: 0.4, gunPaint: { HW_PaintTint: '#2f8cff' } }} />
        </div>
        <div className="rival gold">
          <Picture look={{ helmet: 'striker', holding: 'ripper', turn: -0.4 }} />
        </div>
        <section className="premium-box">
          <h2 className="display">
            <Icon name="crown" /> Premium pass
          </h2>
          <ul>
            <li>
              <Icon name="check" /> Unlock premium rewards
            </li>
            <li>
              <Icon name="check" /> +{PREMIUM.xpBonus * 100}% XP gain
            </li>
            <li>
              <Icon name="check" /> Exclusive skins and emotes
            </li>
          </ul>
          {wallet.premium ? (
            <strong className="display">
              <Icon name="check" /> Unlocked
            </strong>
          ) : (
            <button className="gold display" disabled={!affordable} onClick={upgrade} title="Paid with gems earned by playing">
              {confirm ? 'Confirm' : price}
            </button>
          )}
          <small>{wallet.premium ? 'Thanks for playing.' : affordable ? 'Gems are earned by playing. No real money.' : `${PREMIUM.price.amount - wallet.gems} more gems needed. Earned by playing.`}</small>
        </section>
      </div>

      <div className="tier-bar">
        <div className="tier-now">
          <small className="display">Tier</small>
          <strong className="display">{Math.min(level, PASS_REWARDS.length)}</strong>
        </div>
        <div className="tier-xp">
          <span>
            {xp.toLocaleString('en')} / {XP_PER_LEVEL.toLocaleString('en')} XP
          </span>
          <Bar value={xp} max={XP_PER_LEVEL} />
        </div>
        <button className="claim-all display" disabled={!waiting.length} onClick={() => claim(waiting)}>
          <Icon name="gift" /> Claim all ({waiting.length})
        </button>
      </div>

      <div className="ladder">
        <div className="lanes">
          <span />
          <b className="display free">
            <Icon name="ticket" /> Free
          </b>
          <b className="display paid">
            <Icon name="crown" /> Premium
          </b>
        </div>
        {PASS_REWARDS.map((_, i) => {
          const n = i + 1;
          return (
            <div key={n} className={n === Math.min(level, PASS_REWARDS.length) ? 'rung now' : 'rung'}>
              <b>{n}</b>
              {tracks.map((t) => {
                const reward = t.rewards[i]!;
                const done = t.claimed.includes(n);
                const ready = t.open && n <= level && !done;
                return (
                  <button
                    key={t.id}
                    className={`cell ${t.id}${ready ? ' ready' : ''}`}
                    aria-disabled={!ready}
                    title={`${rewardName(reward)}${done ? ' (collected)' : ready ? ' (click to claim)' : t.open ? ` (reach tier ${n})` : ' (premium)'}`}
                    onClick={() => ready && claim([[n, t.id]])}
                  >
                    <RewardArt reward={reward} />
                    <small>{amount(reward)}</small>
                    {done ? (
                      <i className="got">
                        <Icon name="check" />
                      </i>
                    ) : (
                      (!t.open || n > level) && t.id === 'premium' && <Icon name="lock" />
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      <section className="pass-card instant">
        <h3 className="display">
          <Icon name="crown" /> Instant rewards <em>(Premium)</em>
        </h3>
        <div>
          {PREMIUM.instant.map((id) => (
            <span key={id} title={cosmetic(id)!.name}>
              <ItemArt item={cosmetic(id)!} />
              <small>{cosmetic(id)!.name}</small>
            </span>
          ))}
          <span>
            <b className="display">
              XP
              <br />+{PREMIUM.xpBonus * 100}%
            </b>
          </span>
        </div>
      </section>
      <section className="pass-card claimed-before">
        {wallet.past.length ? (
          wallet.past.map((past) => <Claimed key={past.season} past={past} />).reverse()
        ) : (
          <button className="yard-link" onClick={() => open('play')}>
            <h3 className="display">Play matches to climb the pass</h3>
          </button>
        )}
      </section>
    </>
  );
}

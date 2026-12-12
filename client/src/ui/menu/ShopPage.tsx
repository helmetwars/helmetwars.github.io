import { BUNDLES, COSMETICS, DAILY_GIFT, EXCHANGES, HELMETS, RARITIES, RARITY_ORDER, SEASON, bundleLevel, cosmetic, type Cosmetic, type Price } from '@helmet-wars/shared';
import { useEffect, useState } from 'react';
import { buyItem, claimDailyGift, exchangeCurrency, levelOf } from '../../game/core/progress';
import { RedeemBox } from './RedeemBox';
import { Icon, type IconName } from '../icons';
import { Currency, ItemArt, Picture, canAfford, describe, equip, equipped, owns, type MenuProps } from './common';

type Section = 'featured' | 'skins' | 'weapons' | 'tools' | 'emotes' | 'effects' | 'packs' | 'currency';

const RAIL: [Section, string, IconName][] = [
  ['featured', 'Featured', 'star'], ['skins', 'Skins', 'helmet'], ['weapons', 'Weapons', 'gun'],
  ['tools', 'Tools', 'pickaxe'], ['emotes', 'Emotes', 'person'], ['effects', 'Effects', 'sparkle'], ['packs', 'Packs', 'tag'],
  ['currency', 'Coins & gems', 'coins'],
];

const list = (...ids: string[]) => ids.map((id) => cosmetic(id)!);
const FEATURED_SKINS = list('skin:void', 'skin:arctic', 'skin:desert', 'skin:neon-racer', 'skin:hazard', 'skin:crimson');
const FEATURED_WEAPONS = list('weapon:ar-gold', 'weapon:spas-gold', 'weapon:sr-gold', 'weapon:mp5-gold', 'weapon:mg-gold', 'weapon:famas-violet');
const FEATURED_EMOTES = list('emote:victory', 'emote:dance', 'emote:wave', 'emote:salute');
const DAILY_MORE = ['tracer:plasma', 'finisher:confetti', 'tool:gold-wrench', 'skin:galaxy', 'weapon:rip-frost', 'emote:laugh'];
/** The daily shop shows three of these, changing at midnight. */
const DAILY = list(...DAILY_MORE, 'skin:forest', 'skin:blue-frost', 'skin:bone', 'skin:scrap-camo', 'skin:frostbite', 'skin:night-medic', 'wrap:midnight', 'wrap:candy', 'wrap:gold');

const FEATURED_TOOLS = list('tool:hammer', 'tool:katana', 'tool:ice-pick', 'tool:neon-katana');

function untilMidnight(): string {
  const now = new Date();
  const minutes = Math.ceil((new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime()) / 60000);
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

const Tag = ({ price }: { price: Price }) => (
  <>
    <Currency kind={price.currency} /> {price.amount.toLocaleString('en')}
  </>
);

export function ShopPage({ settings, change, profile, refresh }: MenuProps) {
  const [section, setSection] = useState<Section>('featured');
  const { wallet } = profile;
  const { level } = levelOf(profile);
  /** Something just bought, being celebrated. */
  const [bought, setBought] = useState('');
  /** The item or bundle opened for a closer look. */
  const [picked, setPicked] = useState('');
  /** An exchange being asked about. */
  const [asking, setAsking] = useState('');
  const [left, setLeft] = useState(untilMidnight);
  useEffect(() => {
    const timer = setInterval(() => setLeft(untilMidnight()), 30000);
    return () => clearInterval(timer);
  }, []);
  const start = (Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000) * 3) % DAILY.length;
  const daily = [0, 1, 2].map((i) => DAILY[(start + i) % DAILY.length]!);

  const good = (item: Cosmetic, fresh = false) => (
    <button key={item.id} className={`good tier ${item.rarity}`} onClick={() => setPicked(item.id)}>
      {fresh && <em className="display">New</em>}
      {!owns(wallet, item.id) && level < RARITIES[item.rarity].level && (
        <i className="needs">
          <Icon name="lock" /> Lv {RARITIES[item.rarity].level}
        </i>
      )}
      <ItemArt item={item} />
      <small>{RARITIES[item.rarity].name}</small>
      {item.type !== 'emote' && <span>{item.name}</span>}
      {item.type === 'skin' && <span className="skin-for">for {HELMETS[item.helmet!].name}</span>}
      <b>{owns(wallet, item.id) ? equipped(settings, item) ? 'Equipped' : 'Owned' : <Tag price={item.price!} />}</b>
    </button>
  );
  const shelf = (title: string, icon: IconName, className: string, more: Section | null, children: React.ReactNode, note?: React.ReactNode) => (
    <section className={`shelf-box ${className}`}>
      <header>
        <Icon name={icon} />
        <h2>{title}</h2>
        {note}
        {more && (
          <button className="view display" onClick={() => setSection(more)}>
            View all →
          </button>
        )}
      </header>
      <div>{children}</div>
    </section>
  );
  const [, setTick] = useState(0);
  const spendCurrency = (id: string) => {
    exchangeCurrency(id);
    refresh();
    setTick((n) => n + 1);
  };
  const gifted = wallet.giftDay === profile.day;
  const gift = (
    <button
      className="good gift"
      disabled={gifted}
      onClick={() => {
        claimDailyGift();
        refresh();
      }}
    >
      <span className="heap" aria-hidden="true">
        <Currency kind="coins" />
        <Currency kind="gems" />
      </span>
      <span>Daily gift</span>
      <b>{gifted ? 'Come back tomorrow' : `Free: ${DAILY_GIFT.coins} + ${DAILY_GIFT.gems} gems`}</b>
    </button>
  );
  const swaps = EXCHANGES.map((offer) => (
    <button
      key={offer.id}
      className={`good exchange ${offer.get.currency}`}
      disabled={!canAfford(wallet, offer.pay)}
      title={`Swap ${offer.pay.amount.toLocaleString('en')} ${offer.pay.currency} for ${offer.get.amount.toLocaleString('en')} ${offer.get.currency}`}
      aria-label={`Swap ${offer.pay.amount.toLocaleString('en')} ${offer.pay.currency} for ${offer.get.amount.toLocaleString('en')} ${offer.get.currency}`}
      onClick={() => setAsking(offer.id)}
    >
      <span className="heap" aria-hidden="true">
        <Currency kind={offer.get.currency} />
        <Currency kind={offer.get.currency} />
        <Currency kind={offer.get.currency} />
      </span>
      <span>+{offer.get.amount.toLocaleString('en')}</span>
      <b>
        <Tag price={offer.pay} />
      </b>
    </button>
  ));
  const pack = (id: string) => {
    const bundle = BUNDLES.find((b) => b.id === id)!;
    const parts = bundle.items.map((i) => cosmetic(i)!);
    const have = parts.every((p) => owns(wallet, p.id));
    return (
      <button key={id} className="good bundle-card" onClick={() => setPicked(id)}>
        <span className="parts">
          {parts.map((p) => (
            <ItemArt key={p.id} item={p} />
          ))}
        </span>
        <span>{bundle.name}</span>
        <b>{have ? 'Owned' : <Tag price={bundle.price} />}</b>
      </button>
    );
  };

  const elite = BUNDLES[0]!;
  const parts = elite.items.map((id) => cosmetic(id)!);
  const full = parts.reduce((sum, p) => sum + (p.price?.amount ?? 0), 0);
  const eliteOwned = parts.every((p) => owns(wallet, p.id));

  const everything: Record<'skins' | 'weapons' | 'tools' | 'emotes' | 'effects', Cosmetic[]> = {
    tools: COSMETICS.filter((c) => c.price && c.type === 'tool'),
    effects: COSMETICS.filter((c) => c.price && (c.type === 'tracer' || c.type === 'finisher')),
    skins: COSMETICS.filter((c) => c.price && (c.type === 'skin' || c.type === 'helmet')),
    weapons: COSMETICS.filter((c) => c.price && (c.type === 'weapon' || c.type === 'wrap')),
    emotes: COSMETICS.filter((c) => c.price && c.type === 'emote'),
  };

  return (
    <>
      <RedeemBox refresh={refresh} />
      <div className="shop-rail" role="tablist">
        {RAIL.map(([id, label, icon]) => (
          <button key={id} role="tab" aria-selected={section === id} onClick={() => setSection(id)}>
            <Icon name={icon} />
            {label}
          </button>
        ))}
      </div>

      {section === 'featured' ? (
        <>
          <button className="elite" onClick={() => setPicked(elite.id)}>
            <span className="elite-copy">
              <em className="display">
                <Icon name="clock" /> Season {SEASON.number}
              </em>
              <b className="display">{elite.name}</b>
              <small className="display">Exclusive skin, weapon and emote!</small>
            </span>
            <span className="elite-hero">
              <Picture look={{ helmet: 'striker', paint: parts[0]!.paint, holding: 'ripper', gunPaint: parts[1]!.paint, turn: -0.35 }} />
            </span>
            <span className="elite-parts">
              {parts.map((p, i) => (
                <span key={p.id}>
                  {i > 0 && <i>+</i>}
                  <span>
                    <ItemArt item={p} />
                  </span>
                </span>
              ))}
            </span>
            <span className="elite-price">
              <s>{full.toLocaleString('en')}</s>
              <strong>{eliteOwned ? 'Owned' : <Tag price={elite.price} />}</strong>
            </span>
            <span className="ribbon display">-{Math.round((1 - elite.price.amount / full) * 100)}%</span>
          </button>
          {shelf('Featured skins', 'helmet', 'skins', 'skins', FEATURED_SKINS.map((c, i) => good(c, i === 0)))}
          {shelf('Weapon skins', 'gun', 'guns', 'weapons', FEATURED_WEAPONS.map((c) => good(c)))}
          {shelf('Tools', 'pickaxe', 'tools', 'tools', FEATURED_TOOLS.map((c) => good(c)))}
          {shelf('Emotes', 'person', 'emotes', 'emotes', FEATURED_EMOTES.map((c) => good(c)))}
          {shelf('Daily shop', 'calendar', 'daily', null, daily.map((c) => good(c)), <em><Icon name="clock" /> {left}</em>)}
          {shelf('Coins & gems', 'coins', 'bank', 'currency', swaps)}
        </>
      ) : (
        <div className="shop-all">
          {section === 'currency' &&
            shelf('Coins & gems', 'coins', 'wide', null, [gift, ...swaps], <span className="why">Swap what you have earned. Nothing here costs real money.</span>)}
          {section === 'packs' && shelf('Packs', 'tag', 'wide', null, BUNDLES.map((b) => pack(b.id)))}
          {(section === 'skins' || section === 'weapons' || section === 'tools' || section === 'emotes' || section === 'effects') && (
            <>
              <ol className="ranks" aria-label="Rarity levels">
                {RARITY_ORDER.map((tier) => {
                  const items = everything[section].filter((c) => c.rarity === tier);
                  const { name, level: opens } = RARITIES[tier];
                  return (
                    <li key={tier} className={`tier ${tier}${level < opens ? ' shut' : ''}`}>
                      <b className="display">{name}</b>
                      <small>
                        {level < opens ? `Opens at level ${opens}` : items.length ? `${items.filter((c) => owns(wallet, c.id)).length} of ${items.length} owned` : 'None here yet'}
                      </small>
                    </li>
                  );
                })}
                <li className="you display">You: level {level}</li>
              </ol>
              {RARITY_ORDER.map((tier) => {
                const items = everything[section].filter((c) => c.rarity === tier);
                if (!items.length) return null;
                return (
                  <div key={tier} className={`tier-group tier ${tier}`}>
                    {shelf(
                      RARITIES[tier].name,
                      level < RARITIES[tier].level ? 'lock' : RAIL.find((r) => r[0] === section)![2],
                      'wide',
                      null,
                      items.map((c) => good(c)),
                      <span className="why">
                        {level < RARITIES[tier].level ? `Reach level ${RARITIES[tier].level} to buy these` : `${items.filter((c) => owns(wallet, c.id)).length} of ${items.length} owned`}
                      </span>,
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}

      {picked && (
        <Closer
          key={picked}
          id={picked}
          close={() => setPicked('')}
          buy={() => {
            if (!buyItem(picked)) return;
            refresh();
            setBought(picked);
            setPicked('');
          }}
          {...{ settings, change, wallet, level }}
        />
      )}
      {asking &&
        EXCHANGES.filter((o) => o.id === asking).map((offer) => (
          <Ask
            key={offer.id}
            question="Do you want to buy this?"
            yes="Yes, swap"
            close={() => setAsking('')}
            accept={() => {
              spendCurrency(offer.id);
              setAsking('');
            }}
          >
            <p className="ask-line">
              +{offer.get.amount.toLocaleString('en')} <Currency kind={offer.get.currency} /> for <Tag price={offer.pay} />
            </p>
          </Ask>
        ))}
      {bought && <Celebrate key={bought} id={bought} close={() => setBought('')} {...{ settings, change }} />}
    </>
  );
}

/** The items behind a shop entry, and the settings change that wears them all. */
function wearable(id: string, settings: MenuProps['settings']) {
  const bundle = BUNDLES.find((b) => b.id === id);
  const items = bundle ? bundle.items.map((i) => cosmetic(i)!) : [cosmetic(id)!];
  return {
    bundle,
    items,
    name: bundle?.name ?? items[0]!.name,
    worn: items.every((i) => equipped(settings, i)),
    // Each part changes settings made by the one before.
    patch: () => items.reduce((patch, i) => ({ ...patch, ...equip({ ...settings, ...patch }, i) }), {}),
  };
}

/** The moment of getting something new: show it off, then wear it now or later. */
function Celebrate({ id, close, settings, change }: Pick<MenuProps, 'settings' | 'change'> & { id: string; close(): void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.code === 'Escape' && close();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [close]);
  const { items, name, patch } = wearable(id, settings);
  // A bundle shines in the colour of its rarest part.
  const best = items.reduce((a, b) => (RARITY_ORDER.indexOf(b.rarity) > RARITY_ORDER.indexOf(a.rarity) ? b : a));
  return (
    <div className={`celebrate tier ${best.rarity}`} role="dialog" aria-label={`You got ${name}`}>
      <span className="rays" />
      <span className="confetti">
        {Array.from({ length: 28 }, (_, i) => (
          <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.17}s`, background: ['#ffd23f', '#4cc0ff', '#ff5aa0', '#7dec6e', '#ffffff'][i % 5] }} />
        ))}
      </span>
      <div className="prize">
        <h2 className="display">You got it!</h2>
        <div className="shown">
          {items.map((i) => (
            <ItemArt key={i.id} item={i} />
          ))}
        </div>
        <h3 className="display">{name}</h3>
        <span className={`rarity ${best.rarity}`}>{best.rarity}</span>
        <p>Equip it now?</p>
        <div className="choices">
          <button
            className="primary display"
            autoFocus
            onClick={() => {
              change(patch());
              close();
            }}
          >
            <Icon name="check" /> Equip
          </button>
          <button className="secondary display" onClick={close}>
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}

/** A small box with one question and two answers. */
function Ask({ question, yes, accept, close, disabled, tier = '', children }: { question: string; yes: string; accept(): void; close(): void; disabled?: boolean; tier?: string; children: React.ReactNode }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.code === 'Escape' && close();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [close]);
  return (
    <div className="closer" onClick={close}>
      <div className={`panel ask ${tier}`} role="dialog" aria-label={question} onClick={(e) => e.stopPropagation()}>
        <h2 className="display">{question}</h2>
        {children}
        <div className="answers">
          <button className="primary display" autoFocus disabled={disabled} onClick={accept}>
            {yes}
          </button>
          <button className="secondary display" onClick={close}>
            No
          </button>
        </div>
      </div>
    </div>
  );
}

/** One item or bundle: "do you want to buy this?", or put it on if it is already yours. */
function Closer({ id, close, buy, settings, change, wallet, level }: Pick<MenuProps, 'settings' | 'change'> & { id: string; close(): void; buy(): void; wallet: MenuProps['profile']['wallet']; level: number }) {
  const { bundle, items, name, worn, patch } = wearable(id, settings);
  const item = items[0]!;
  const price = (bundle ?? item).price!;
  const have = items.every((i) => owns(wallet, i.id));
  const needs = bundle ? bundleLevel(bundle.items) : RARITIES[item.rarity].level;
  const short = level < needs ? `Unlocks at level ${needs}. You are level ${level}.` : !canAfford(wallet, price) ? `You need ${(price.amount - wallet[price.currency]).toLocaleString('en')} more ${price.currency}.` : '';
  return (
    <Ask
      question={have ? (worn ? 'You are wearing this' : 'Do you want to equip this?') : 'Do you want to buy this?'}
      yes={have ? (worn ? 'Equipped' : 'Yes, equip') : 'Yes, buy'}
      disabled={have ? worn : !!short}
      tier={`tier ${item.rarity}`}
      close={close}
      accept={() => {
        if (!have) return buy();
        change(patch());
        close();
      }}
    >
      <div className="shown">
        {items.map((i) => (
          <ItemArt key={i.id} item={i} />
        ))}
      </div>
      <h3 className="display">{name}</h3>
      {!bundle && item.type === 'skin' && <p className="skin-for">for {HELMETS[item.helmet!].name}</p>}
      {!bundle && <span className={`rarity ${item.rarity}`}>{item.rarity}</span>}
      <p className="ask-note">{bundle ? `${items.map((i) => i.name).join(' + ')}. Looks only: it never changes combat.` : describe(item)}</p>
      {!have && (
        <p className="ask-line">
          <Tag price={price} />
        </p>
      )}
      {!have && short && (
        <p className="short">
          {level < needs && <Icon name="lock" />} {short}
        </p>
      )}
    </Ask>
  );
}

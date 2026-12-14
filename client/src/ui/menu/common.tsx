import { SEASON, WEAPONS, type NetProfile, cosmetic, owns, type Cosmetic, type Reward, type Wallet, type WeaponId } from '@helmet-wars/shared';
import type { CSSProperties, ReactNode } from 'react';
import type { Look as GameLook } from '../../game/core/Game';
import type { Session, SessionState } from '../../game/networking/session';
import type { Profile } from '../../game/core/progress';
import { DEFAULT_SETTINGS, type Settings } from '../../game/core/settings';
import { Coin, Icon, type IconName } from '../icons';
import { useThumbnail, type Look } from '../thumbnails';

export type Tab = 'home' | 'play' | 'room' | 'online' | 'armory' | 'locker' | 'shop' | 'pass' | 'career' | 'leaderboard' | 'settings' | 'versions';

/** Something to try on the menu helmet without equipping it. */
export type Preview = GameLook | null;

/** Your connection to online rooms, as the menus use it. */
export interface Online {
  state: SessionState;
  session: Session;
  /** The room code being typed. */
  code: string;
  setCode(code: string): void;
  /** How you will appear to others. */
  you(): NetProfile;
}

/** Shown on a play button that cannot work. */
export const BLOCKED = '3D is blocked';

export interface MenuProps {
  online: Online;
  settings: Settings;
  change(patch: Partial<Settings>): void;
  profile: Profile;
  /** Reload the profile after something changed it. */
  refresh(): void;
  open(tab: Tab): void;
  loading: boolean;
  /** 3D graphics could not start, so nothing can be played. */
  blocked: boolean;
  /** Starts a match with the saved setup, or free practice. */
  /** Starts a match, or practice: alone, or with the tutorial. */
  play(match: boolean, lesson?: boolean): void;
  preview(preview: Preview): void;
}

export function Picture({ look }: { look: Look }) {
  const url = useThumbnail(look);
  return url ? <img src={url} alt="" draggable={false} /> : <span className="picture-wait" />;
}

/** Weapons used to show off each wrap, so the shop is not six copies of one gun. */
const SHOWCASE: WeaponId[] = ['ripper', 'zipper', 'boomstick', 'longshot', 'tagger', 'sidekick', 'stinger', 'hauler', 'eagle', 'whisper', 'thumper', 'buzzsaw', 'cannon'];

export function lookOf(item: Cosmetic): Look {
  if (item.type === 'tool') return { tool: item.tool, paint: item.paint };
  // Trails and effects have no model: they are drawn by `ItemArt`.
  if (item.type === 'tracer' || item.type === 'finisher') return { helmet: 'striker' };
  if (item.type === 'weapon') return { weapon: item.weapon, paint: item.paint };
  if (item.type === 'emote') return { helmet: 'striker' };
  if (item.type !== 'wrap') return { helmet: item.helmet, paint: item.paint };
  let sum = 0;
  for (const letter of item.id) sum += letter.charCodeAt(0);
  return { weapon: SHOWCASE[sum % SHOWCASE.length]!, paint: item.paint };
}

export const previewOf = (item: Cosmetic): Preview => {
  if (item.type === 'helmet') return { helmet: item.helmet };
  if (item.type === 'skin') return { helmet: item.helmet, skin: item.id };
  if (item.type === 'weapon') return { weapon: item.weapon, weaponSkin: item.id };
  if (item.type === 'emote') return { emote: item.emote };
  if (item.type === 'tool') return { tool: item.id };
  if (item.type === 'tracer' || item.type === 'finisher') return null;
  return { wrap: item.id, weapon: lookOf(item).weapon };
};

const DESCRIPTIONS: Record<string, string> = {
  'helmet:striker': 'The classic helmet. Clean, simple and ready for battle.',
  'helmet:titan': 'Heavy plate and a face grille. Looks like it has seen worse.',
  'helmet:phantom': 'A deep hood and a stare that follows you.',
  'helmet:volt': 'Charged chevrons and glowing side pods.',
  'helmet:jet': 'Flight-medic white with a red cross.',
  'helmet:knight': 'Riveted steel with a feather plume.',
  'helmet:astro': 'Gold visor, antenna and mission stripes.',
  'helmet:viking': 'Horns, a nose guard and a magnificent beard.',
  'helmet:samurai': 'Lacquered red plates under a golden crest.',
  'helmet:diver': 'Brass, bolts and an air line from the deep.',
  'helmet:robot': 'Square plates, twin aerials and a glowing grille.',
  'helmet:pumpkin': 'Ribbed, grinning and freshly picked.',
  'helmet:shark': 'A tall fin and far too many teeth.',
  'helmet:dragon': 'Ivory horns and a golden spine.',
  'helmet:alien': 'From somewhere with better antennas.',
  'helmet:wizard': 'A very tall hat with a gold star.',
  'helmet:gladiator': 'Bronze bars under a red crest.',
  'helmet:bunny': 'Long ears, big teeth, higher jumps.',
  'helmet:cat': 'Night prowler with pink ears and whiskers.',
  'helmet:frog': 'Big eyes, bigger jumps in spirit.',
  'helmet:king': 'A golden crown with every jewel in it.',
  'helmet:unicorn': 'A spiral horn and a rainbow mane.',
  'helmet:cowboy': 'Wide brim, brass star and a red bandana.',
  'helmet:reaper': 'A grinning skull with purple fire for eyes.',
};

const KINDS: Record<Cosmetic['type'], string> = {
  helmet: 'A new helmet.',
  skin: 'A new paint scheme.',
  wrap: 'Repaints every weapon you carry.',
  weapon: 'A skin for one weapon.',
  emote: 'Press B in a match to say it.',
  tool: 'Your melee tool: press V to swing. Every tool hits the same.',
  tracer: 'The color of your bullet trails.',
  finisher: 'What bursts from an opponent you eliminate.',
};

export const describe = (item: Cosmetic) => DESCRIPTIONS[item.id] ?? `${KINDS[item.type]} Looks only: it never changes combat.`;

export const Bar = ({ value, max }: { value: number; max: number }) => (
  <span className="bar" role="meter" aria-label="Progress" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)}>
    <i style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
  </span>
);

/** Marks anything that does not work yet. */
export const Soon = () => <span className="soon">Soon</span>;

export function Panel({ icon, title, action, className = '', children }: { icon?: IconName; title?: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`panel ${className}`}>
      {title && (
        <header>
          {icon && <Icon name={icon} />}
          <h2>{title}</h2>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

/** The big page name at the top left. */
export const Title = ({ name, note }: { name: string; note?: string }) => (
  <div className="title">
    <h1 className="display">{name}</h1>
    {note && <p className="display">{note}</p>}
  </div>
);

/** The column of section buttons beside a page. */
export function Rail<T extends string>({ options, value, pick }: { options: [T, string, IconName][]; value: T; pick(value: T): void }) {
  return (
    <div className="rail" role="tablist">
      {options.map(([id, label, icon]) => (
        <button key={id} role="tab" className="display" aria-selected={value === id} onClick={() => pick(id)}>
          <Icon name={icon} />
          {label}
        </button>
      ))}
    </div>
  );
}

export const Currency = ({ kind }: { kind: 'coins' | 'gems' }) => (kind === 'coins' ? <Coin /> : <Icon name="gem" label="gems" />);

/** An item's picture; an emote is shown as the helmet doing it. */
export function ItemArt({ item }: { item: Cosmetic }) {
  if (item.type === 'tracer' || item.type === 'finisher') {
    return <span className={`fx ${item.type}`} style={{ '--a': item.colors![0], '--b': item.colors![1] } as CSSProperties} />;
  }
  if (item.type !== 'emote') return <Picture look={lookOf(item)} />;
  return (
    <span className={`emote-art ${item.emote}`}>
      <Picture look={{ helmet: 'striker', turn: 0 }} />
      <em className="display">{item.name}</em>
    </span>
  );
}

export function RewardArt({ reward }: { reward: Reward }) {
  if (reward.kind === 'item') return <ItemArt item={cosmetic(reward.id)!} />;
  if (reward.kind === 'xp') return <span className="money xp display">XP</span>;
  return (
    <span className={`money ${reward.kind}`}>
      <Currency kind={reward.kind} />
    </span>
  );
}

export const rewardName = (reward: Reward) => (reward.kind === 'item' ? cosmetic(reward.id)!.name : `${reward.amount} ${reward.kind === 'xp' ? 'XP' : reward.kind}`);

/** Whether an item is worn right now. */
export function equipped(settings: Settings, item: Cosmetic): boolean {
  if (item.type === 'helmet') return settings.helmet === item.helmet;
  if (item.type === 'skin') return settings.skins[item.helmet!] === item.id;
  if (item.type === 'weapon') return settings.weaponSkins[item.weapon!] === item.id;
  if (item.type === 'emote') return settings.emote === item.id;
  if (item.type === 'tool' || item.type === 'tracer' || item.type === 'finisher') return settings[item.type] === item.id;
  return settings.wrap === item.id;
}

/** The settings change that wears an item. One helmet, one wrap or skin at a time. */
export function equip(settings: Settings, item: Cosmetic): Partial<Settings> {
  if (item.type === 'helmet') return { helmet: item.helmet! };
  if (item.type === 'skin') return { helmet: item.helmet!, skins: { ...settings.skins, [item.helmet!]: item.id } };
  // A single gun skin takes the place of a wrap, so only one of the two is ever worn.
  if (item.type === 'weapon') return { weaponSkins: { ...settings.weaponSkins, [item.weapon!]: item.id }, wrap: '' };
  if (item.type === 'emote') return { emote: item.id };
  if (item.type === 'tool' || item.type === 'tracer' || item.type === 'finisher') return { [item.type]: item.id };
  // A wrap covers every gun, so it takes the place of single skins.
  return { wrap: item.id, weaponSkins: {} };
}

/** Takes an item off: the default for its slot comes back. */
export function unequip(settings: Settings, item: Cosmetic): Partial<Settings> {
  if (item.type === 'helmet') return { helmet: DEFAULT_SETTINGS.helmet };
  if (item.type === 'skin') return { skins: { ...settings.skins, [item.helmet!]: '' } };
  if (item.type === 'weapon') {
    const { [item.weapon!]: _gone, ...rest } = settings.weaponSkins;
    return { weaponSkins: rest };
  }
  if (item.type === 'emote' || item.type === 'tool' || item.type === 'tracer' || item.type === 'finisher') return { [item.type]: DEFAULT_SETTINGS[item.type] };
  return { wrap: '' };
}

/** Where a locked item comes from now. 'ended': only an earlier season's pass gave it. */
export function sourceOf(item: Cosmetic): 'shop' | 'pass' | 'ended' {
  if (item.price) return 'shop';
  const running = [...SEASON.free, ...SEASON.premium].some((r) => r.kind === 'item' && r.id === item.id) || SEASON.instant.includes(item.id);
  return running ? 'pass' : 'ended';
}

export const canAfford = (wallet: Wallet, price: { currency: 'coins' | 'gems'; amount: number }) => wallet[price.currency] >= price.amount;
export const weaponName = (id: WeaponId) => WEAPONS[id].name;
export { owns };

/** The side you would like. Left to the game by default, and changeable during a match. */
export function TeamChoice({ settings, change }: Pick<MenuProps, 'settings' | 'change'>) {
  return (
    <div className="team-choice" role="radiogroup" aria-label="Your team">
      <span className="display">Your team</span>
      {(
        [
          ['auto', 'Auto'],
          ['blue', 'Blue'],
          ['red', 'Red'],
        ] as const
      ).map(([id, label]) => (
        <button key={id} role="radio" className={`display ${id}`} aria-checked={settings.team === id} onClick={() => change({ team: id })}>
          {label}
        </button>
      ))}
    </div>
  );
}

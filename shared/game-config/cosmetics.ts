import type { HelmetId, WeaponId } from '../types';

/**
 * Everything that can be owned. All of it is cosmetic: nothing here may change combat.
 * Coins and gems are earned by playing; there are no payments.
 */
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';

/** From the plainest up. Dearer items are rarer, and rarer ones open at higher player levels. */
export const RARITIES: Record<Rarity, { name: string; level: number; color: string }> = {
  common: { name: 'Common', level: 1, color: '#9aa3b8' },
  uncommon: { name: 'Uncommon', level: 1, color: '#43c05a' },
  rare: { name: 'Rare', level: 3, color: '#2f8ef0' },
  epic: { name: 'Epic', level: 6, color: '#9a4cf0' },
  legendary: { name: 'Legendary', level: 10, color: '#f29a14' },
  mythic: { name: 'Mythic', level: 15, color: '#ff3d6e' },
};

export const RARITY_ORDER = Object.keys(RARITIES) as Rarity[];

/** What a price makes an item. A gem is worth about five coins. */
function tierOf({ currency, amount }: Price): Rarity {
  const value = currency === 'gems' ? amount * 5 : amount;
  return value < 500 ? 'common' : value < 900 ? 'uncommon' : value < 1500 ? 'rare' : value < 2500 ? 'epic' : value < 4000 ? 'legendary' : 'mythic';
}
export type ItemType = 'helmet' | 'skin' | 'wrap' | 'weapon' | 'emote' | 'tool' | 'tracer' | 'finisher';

/** The shapes of melee tools. Each can be painted differently. */
export type ToolId = 'wrench' | 'pickaxe' | 'hammer' | 'katana' | 'axe' | 'bat' | 'shovel' | 'crowbar';

/** Little performances the helmet can do. The client animates them; they change nothing in a fight. */
export type EmoteId =
  | 'nod' | 'victory' | 'dance' | 'wave' | 'salute' | 'spin' | 'flip' | 'cheer' | 'flex'
  | 'bounce' | 'headbang' | 'tornado' | 'float' | 'wiggle' | 'bow' | 'slam' | 'laugh' | 'robot' | 'dizzy' | 'peek' | 'roll';

export interface Price {
  currency: 'coins' | 'gems';
  amount: number;
}

export interface Cosmetic {
  /** "helmet:knight", "skin:neon-racer", "wrap:midnight". */
  id: string;
  type: ItemType;
  name: string;
  rarity: Rarity;
  /** Absent: not sold (owned from the start, or a battle pass reward). */
  price?: Price;
  /** The helmet shown, or for a skin the one it fits. */
  helmet?: HelmetId;
  /** Repaint: library material name to colour. */
  paint?: Record<string, string>;
  /** For a weapon skin, the one gun it paints. */
  weapon?: WeaponId;
  emote?: EmoteId;
  tool?: ToolId;
  /** The two colors of a bullet trail or an elimination effect. */
  colors?: [string, string];
  /** Owned by everyone from the start. */
  free?: boolean;
}

const coins = (amount: number): Price => ({ currency: 'coins', amount });
const gems = (amount: number): Price => ({ currency: 'gems', amount });

const helmet = (id: HelmetId, name: string, rarity: Rarity, price?: Price): Cosmetic => ({ id: `helmet:${id}`, type: 'helmet', name, rarity, price, helmet: id });

const skin = (id: string, name: string, base: HelmetId, rarity: Rarity, paint: Record<string, string>, price?: Price): Cosmetic => ({
  id: `skin:${id}`, type: 'skin', name, rarity, price, helmet: base, paint,
});

/** A weapon wrap repaints every gun: body, shroud, dark parts and glow. */
const wrap = (id: string, name: string, rarity: Rarity, body: string, shroud: string, dark: string, glow: string, price?: Price): Cosmetic => ({
  id: `wrap:${id}`, type: 'wrap', name, rarity, price,
  paint: { HW_PaintTint: body, HW_PaintOffWhite: shroud, HW_PaintCharcoal: dark, HW_EnergyOrange: glow },
});

/** A weapon skin paints one gun, and wins over a wrap on that gun. */
const weaponSkin = (id: string, name: string, weapon: WeaponId, rarity: Rarity, body: string, shroud: string, price?: Price, dark = '#34363f'): Cosmetic => ({
  id: `weapon:${id}`, type: 'weapon', name, rarity, price, weapon,
  paint: { HW_PaintTint: body, HW_PaintOffWhite: shroud, HW_PaintCharcoal: dark },
});

/** An emote is something you say, with a move to go with it. Its name is the line. */
const emote = (id: EmoteId, name: string, rarity: Rarity, price?: Price, free?: boolean): Cosmetic => ({ id: `emote:${id}`, type: 'emote', name, rarity, price, free, emote: id });

/** Paint for a Striker: shell, stripes, pinstripe, trim and eyes. */
const striker = (shell: string, stripes: string, pin: string, trim: string, eyes: string, core = '#fff4d0') => ({
  HW_PaintYellow: shell, HW_PaintOrange: stripes, HW_PaintOffWhite: pin, HW_PaintCharcoal: trim, HW_EyeAmber: eyes, HW_EyeCore: core,
});

const tool = (id: string, name: string, shape: ToolId, rarity: Rarity, price?: Price, paint?: Record<string, string>, free?: boolean): Cosmetic => ({
  id: `tool:${id}`, type: 'tool', name, rarity, price, paint, free, tool: shape,
});

/** Painted steel, handle and accent of a tool. */
const metal = (steel: string, handle: string, accent: string) => ({ HW_PaintSteel: steel, HW_Wood: handle, HW_PaintTint: accent });

/** A bullet trail: the trail behind and the bright bolt. */
const tracer = (id: string, name: string, rarity: Rarity, trail: string, core: string, price?: Price, free?: boolean): Cosmetic => ({
  id: `tracer:${id}`, type: 'tracer', name, rarity, price, free, colors: [trail, core],
});

/** What bursts from an opponent you eliminate. */
const finisher = (id: string, name: string, rarity: Rarity, burst: string, pieces: string, price?: Price, free?: boolean): Cosmetic => ({
  id: `finisher:${id}`, type: 'finisher', name, rarity, price, free, colors: [burst, pieces],
});

const CATALOGUE: readonly Cosmetic[] = [
  helmet('striker', 'Striker', 'common'),
  helmet('titan', 'Titan', 'common'),
  helmet('phantom', 'Phantom', 'common'),
  helmet('volt', 'Volt', 'common'),
  helmet('jet', 'Jet', 'common'),
  helmet('knight', 'Knight', 'rare', coins(900)),
  helmet('astro', 'Astro', 'epic', coins(1400)),
  helmet('viking', 'Viking', 'epic', coins(1600)),
  helmet('samurai', 'Samurai', 'legendary', gems(180)),
  helmet('diver', 'Deep Diver', 'epic', coins(1500)),
  helmet('robot', 'Mech', 'epic', coins(1400)),
  helmet('pumpkin', 'Pumpkin', 'rare', coins(900)),
  helmet('shark', 'Shark', 'rare', coins(1100)),
  helmet('dragon', 'Dragon', 'legendary', gems(450)),
  helmet('alien', 'Visitor', 'rare', coins(1000)),
  helmet('wizard', 'Wizard', 'legendary', gems(350)),
  helmet('gladiator', 'Gladiator', 'legendary', gems(400)),
  helmet('bunny', 'Bunny', 'rare', coins(950)),
  helmet('cat', 'Alley Cat', 'rare', coins(1100)),
  helmet('frog', 'Hopper', 'uncommon', coins(750)),
  helmet('king', 'The King', 'mythic', gems(1100)),
  helmet('unicorn', 'Unicorn', 'mythic', gems(950)),
  helmet('cowboy', 'Sheriff', 'rare', coins(1400)),
  helmet('reaper', 'Reaper', 'epic', gems(700)),

  { ...skin('classic-orange', 'Classic Orange', 'striker', 'common', { HW_PaintYellow: '#ff7924', HW_PaintOrange: '#f4f3ed', HW_PaintOffWhite: '#ff7924' }), free: true },
  skin('neon-racer', 'Neon Racer', 'striker', 'epic', { HW_PaintYellow: '#23222e', HW_PaintOrange: '#2ff0ff', HW_PaintCharcoal: '#c52fd8', HW_EyeAmber: '#ff6bf0', HW_EyeCore: '#ffd0fb' }, gems(750)),
  skin('scrap-camo', 'Scrapyard Camo', 'striker', 'rare', { HW_PaintYellow: '#68754a', HW_PaintOrange: '#d2722a', HW_EyeAmber: '#ff6f9c' }, coins(700)),
  skin('hazard', 'Hazard', 'striker', 'rare', { HW_PaintYellow: '#ffc21a', HW_PaintOrange: '#22232a', HW_PaintOffWhite: '#22232a' }, coins(1200)),
  skin('void', 'Void', 'striker', 'epic', striker('#33224f', '#14101f', '#a45cff', '#17121f', '#d05cff', '#f2d4ff'), gems(750)),
  skin('arctic', 'Arctic', 'striker', 'epic', striker('#eef3fa', '#3f86e8', '#b9d8ff', '#8f9db5', '#3fb4ff', '#dcf2ff'), gems(750)),
  skin('desert', 'Desert Sand', 'striker', 'rare', striker('#c9a474', '#8a6a46', '#e8d3ac', '#5a4630', '#ffb53a'), coins(1200)),
  skin('crimson', 'Scarlet Racer', 'striker', 'epic', striker('#d12b30', '#f4f3ed', '#7e1218', '#2a1a1c', '#ffd23a'), gems(750)),
  skin('forest', 'Forest', 'striker', 'rare', striker('#5f7338', '#2f3a20', '#a3a860', '#25291c', '#ffc23a'), coins(1000)),
  skin('blue-frost', 'Blue Frost', 'striker', 'rare', striker('#3a7fd0', '#a9d4ff', '#17406e', '#1c2c44', '#8fe4ff', '#e4fbff'), coins(1000)),
  skin('bone', 'Bone', 'striker', 'epic', striker('#26272e', '#e9e6da', '#e9e6da', '#e9e6da', '#ff3a2a', '#ffc4b4'), gems(700)),
  skin('elite', 'Elite', 'striker', 'legendary', striker('#1c1d24', '#ffc21a', '#ffc21a', '#2b2d36', '#ffd21f'), gems(900)),
  skin('gold-guard', 'Gold Guard', 'striker', 'epic', striker('#e8a815', '#26242a', '#fff0b0', '#2c2820', '#35d2ff', '#d4f6ff')),
  skin('blue-squad', 'Blue Squad', 'striker', 'rare', striker('#1f6fe0', '#f4f3ed', '#7fc4ff', '#1a2438', '#6fe0ff', '#e4fbff')),
  skin('gold-champion', 'Gold Champion', 'striker', 'legendary', striker('#17161c', '#ffc933', '#ffe9a0', '#ffb51a', '#fff4c0', '#ffffff')),
  skin('rust-bucket', 'Rust Bucket', 'titan', 'common', { HW_TitanGrey: '#8a4a2c', HW_PaintCharcoal: '#3a2418', HW_EyeCyan: '#ffb21f' }, coins(450)),
  skin('frostbite', 'Frostbite', 'titan', 'rare', { HW_TitanGrey: '#bfe4f5', HW_PaintCharcoal: '#35607e', HW_EyeCyan: '#2f9bff' }, coins(800)),
  skin('crimson-hood', 'Crimson Hood', 'phantom', 'rare', { HW_PaintPurple: '#a51d2c', HW_EyePurple: '#ff5436' }, coins(800)),
  skin('void-walker', 'Void Walker', 'phantom', 'epic', { HW_PaintPurple: '#15121f', HW_EyePurple: '#3dffd0' }, gems(100)),
  skin('lime-charge', 'Lime Charge', 'volt', 'common', { HW_PaintBlue: '#3f9e2c', HW_PaintSky: '#d6ff3d', HW_EyeCyan: '#e9ff6a' }, coins(500)),
  skin('night-medic', 'Night Medic', 'jet', 'rare', { HW_PaintOffWhite: '#2a2f3d', HW_PaintRed: '#2fd2ff', HW_PaintCharcoal: '#10131c' }, coins(800)),
  skin('black-knight', 'Black Knight', 'knight', 'epic', { HW_PaintSteel: '#2a2b33', HW_PaintOffWhite: '#7b2cd6', HW_PaintRed: '#7b2cd6', HW_EyeAmber: '#c95cff' }, gems(90)),
  skin('season-chrome', 'Season Chrome', 'striker', 'legendary', { HW_PaintYellow: '#dfe6f2', HW_PaintOrange: '#ffb51a', HW_PaintCharcoal: '#68718a', HW_EyeAmber: '#35d2ff', HW_EyeCore: '#d4f6ff' }),
  skin('ember-viking', 'Ember Viking', 'viking', 'legendary', { HW_PaintSteel: '#3a2a2a', HW_Wood: '#ff7924', HW_EyeAmber: '#ff4a1a' }),

  wrap('hazard', 'Hazard Tape', 'common', '#ffc21a', '#23242b', '#34363f', '#ff7924', coins(350)),
  wrap('camo', 'Woodland', 'common', '#5d6e3f', '#a89a6a', '#2f3526', '#d2722a', coins(350)),
  wrap('midnight', 'Midnight', 'rare', '#171a28', '#3b4468', '#0d0f18', '#35d2ff', coins(650)),
  wrap('candy', 'Candy Pop', 'rare', '#ff5fa8', '#7ff0e0', '#5b2c6f', '#ffe45e', coins(650)),
  wrap('crimson', 'Crimson Core', 'epic', '#a51d2c', '#1c1c22', '#2c1318', '#ff5436', coins(1100)),
  wrap('neon', 'Neon Grid', 'epic', '#1f1c33', '#c52fd8', '#0f0d1c', '#2ff0ff', gems(110)),
  wrap('gold', 'Gold Rush', 'legendary', '#ffb51a', '#fff0b8', '#6d4a08', '#fff4c0', gems(250)),
  wrap('ember', 'Season Ember', 'epic', '#ff5a1a', '#2a1c20', '#5a1408', '#ffd23f'),
  wrap('spray-blue', 'Blue Spray', 'common', '#2f7fe0', '#e8f1ff', '#1c2a44', '#7fd4ff'),
  wrap('spray-orange', 'Orange Spray', 'common', '#ff6a14', '#ffd9b0', '#33241c', '#ffb21f'),
  wrap('urban', 'Urban Gray', 'rare', '#7d8494', '#c9ced9', '#2c303a', '#ff7924'),
  wrap('blue-camo', 'Tidal', 'rare', '#24609c', '#7fb8e8', '#14304e', '#bfe8ff'),
  wrap('red-camo', 'Redline', 'epic', '#8e2420', '#3a1512', '#1e0c0b', '#ff5436'),

  weaponSkin('ar-gold', 'Gold Ripper', 'ripper', 'epic', '#ffb51a', '#2c2d34', coins(1500)),
  weaponSkin('spas-gold', 'Gold Boomstick', 'boomstick', 'epic', '#f5a312', '#fff0c4', coins(1400)),
  weaponSkin('sr-gold', 'Gold Longshot', 'longshot', 'epic', '#ffbc1f', '#2c2d34', coins(1800)),
  weaponSkin('mp5-gold', 'Gold Zipper', 'zipper', 'rare', '#ffa81a', '#34363f', coins(1200)),
  weaponSkin('mg-gold', 'Gold Hauler', 'hauler', 'epic', '#ffb01a', '#ffe9a8', coins(2000)),
  weaponSkin('famas-violet', 'Violet Tagger', 'tagger', 'legendary', '#9b46e8', '#d9b4ff', gems(850), '#3a1f5c'),
  weaponSkin('ar-elite', 'Elite Ripper', 'ripper', 'legendary', '#ffc21a', '#17181e', gems(650), '#17181e'),
  weaponSkin('ar-sunset', 'Sunset Ripper', 'ripper', 'epic', '#ff4a2a', '#ffd23f'),
  weaponSkin('ump-violet', 'Violet Stinger', 'stinger', 'epic', '#8a3fd8', '#e4ccff', undefined, '#2c1848'),
  weaponSkin('famas-tide', 'Tidal Tagger', 'tagger', 'epic', '#1f86d8', '#bfe8ff'),

  emote('nod', 'GG', 'common', undefined, true),
  emote('victory', 'I WIN!', 'epic', coins(500)),
  emote('dance', 'Too easy', 'epic', coins(500)),
  emote('wave', 'Hi!', 'rare', coins(300)),
  emote('salute', 'Respect', 'rare', coins(300)),
  emote('spin', 'Wheee!', 'rare'),
  emote('flip', 'Watch this', 'epic'),
  emote('cheer', "Let's go!", 'epic'),
  emote('flex', 'Bow down', 'legendary', gems(400)),
  emote('wiggle', 'Haha', 'common', coins(200)),
  emote('bow', 'Well played', 'common', coins(250)),
  emote('peek', 'Boo!', 'common', coins(250)),
  emote('bounce', 'Nice try', 'rare', coins(350)),
  emote('laugh', 'LOL', 'rare', coins(350)),
  emote('headbang', 'Rock on', 'rare', coins(400)),
  emote('dizzy', 'Oof', 'rare', coins(450)),
  emote('robot', 'Beep boop', 'epic', coins(600)),
  emote('roll', 'Catch me', 'epic', coins(700)),
  emote('float', 'So chill', 'epic', gems(150)),
  emote('slam', 'You lose!', 'legendary', gems(250)),
  emote('tornado', 'Sit down!', 'legendary', gems(350)),

  skin('molten', 'Molten', 'striker', 'legendary', striker('#2a1712', '#ff5a14', '#ffc23a', '#3a1a10', '#ff7a1a', '#ffe0b0'), gems(850)),
  skin('mint', 'Mint', 'striker', 'rare', striker('#8fe8c4', '#ffffff', '#2f9c7a', '#1f4a40', '#2fd8a8', '#e0fff4'), coins(900)),
  skin('bubblegum', 'Bubblegum', 'striker', 'rare', striker('#ff7fbf', '#fff0f8', '#8a2f78', '#5b2150', '#ffe45e'), coins(900)),
  skin('desert-titan', 'Dune Plate', 'titan', 'rare', { HW_TitanGrey: '#c8a46a', HW_PaintCharcoal: '#5c4326', HW_EyeCyan: '#ff9a1f' }, coins(800)),
  skin('toxic-titan', 'Toxic', 'titan', 'epic', { HW_TitanGrey: '#2c3324', HW_PaintCharcoal: '#9be01a', HW_EyeCyan: '#d6ff3d' }, coins(1100)),
  skin('ocean-hood', 'Deep Sea', 'phantom', 'rare', { HW_PaintPurple: '#12507a', HW_EyePurple: '#5ff0ff' }, coins(800)),
  skin('ghost-hood', 'Ghost', 'phantom', 'epic', { HW_PaintPurple: '#e8ecf4', HW_EyePurple: '#3a8cff' }, coins(1200)),
  skin('inferno-volt', 'Inferno', 'volt', 'epic', { HW_PaintBlue: '#b81f14', HW_PaintSky: '#ffa01a', HW_EyeCyan: '#ffd23f' }, coins(1100)),
  skin('royal-jet', 'Royal Medic', 'jet', 'epic', { HW_PaintOffWhite: '#f2e6c8', HW_PaintRed: '#6b2bbd', HW_PaintCharcoal: '#2a1f40' }, coins(1100)),
  skin('rose-knight', 'Rose Knight', 'knight', 'epic', { HW_PaintSteel: '#d98aa0', HW_PaintOffWhite: '#fff0f2', HW_PaintRed: '#ffffff' }, coins(1200)),
  skin('mars-astro', 'Mars Walker', 'astro', 'epic', { HW_PaintOffWhite: '#c9522a', HW_Gold: '#2b2d36', HW_PaintOrange: '#f4f3ed', HW_PaintSky: '#ffd23f' }, gems(300)),
  skin('frost-viking', 'Frost Viking', 'viking', 'epic', { HW_PaintSteel: '#9fc8e8', HW_Wood: '#4a6a8a', HW_PaintOrange: '#f4f8ff', HW_EyeAmber: '#35d2ff' }, gems(300)),
  skin('shadow-samurai', 'Shadow Samurai', 'samurai', 'legendary', { HW_PaintRed: '#1c1d28', HW_Gold: '#c8ccd8', HW_EyeAmber: '#ff3a4a' }, gems(500)),

  wrap('ocean', 'Tide Pool', 'common', '#1f9ab0', '#d8f6f2', '#12404c', '#7ff0e0', coins(400)),
  wrap('forest', 'Pine', 'common', '#2f5c34', '#c8d8a8', '#172a18', '#d6ff3d', coins(400)),
  wrap('royal', 'Royal', 'epic', '#5a2bb0', '#ffd23f', '#24104a', '#ffe98a', coins(1100)),
  wrap('ice', 'Black Ice', 'legendary', '#bfeaff', '#ffffff', '#1c3048', '#5fd8ff', gems(280)),
  weaponSkin('boom-lava', 'Lava Boomstick', 'boomstick', 'epic', '#e0300f', '#ffb51a', coins(1200)),
  weaponSkin('long-frost', 'Frost Longshot', 'longshot', 'epic', '#6fc8ff', '#f2faff', coins(1300), '#1c3048'),
  weaponSkin('zip-candy', 'Candy Zipper', 'zipper', 'rare', '#ff5fa8', '#7ff0e0', coins(900), '#5b2c6f'),
  weaponSkin('side-gold', 'Gold Sidekick', 'sidekick', 'rare', '#ffb51a', '#fff0c4', coins(800)),
  weaponSkin('side-neon', 'Neon Sidekick', 'sidekick', 'epic', '#c52fd8', '#2ff0ff', gems(220), '#1f1c33'),
  weaponSkin('sting-hornet', 'Hornet Stinger', 'stinger', 'rare', '#ffd21f', '#17181e', coins(900), '#17181e'),
  weaponSkin('haul-army', 'Field Hauler', 'hauler', 'rare', '#6a7a3a', '#c8b884', coins(900), '#2a301c'),
  weaponSkin('tag-ember', 'Ember Tagger', 'tagger', 'rare', '#ff6a14', '#2a1c20', coins(1000)),
  tool('wrench', 'Wrench', 'wrench', 'common', undefined, undefined, true),
  tool('pickaxe', 'Pickaxe', 'pickaxe', 'common', undefined, undefined, true),
  tool('hammer', 'Hammer', 'hammer', 'rare', coins(1000)),
  tool('katana', 'Katana', 'katana', 'epic', gems(650)),
  tool('axe', 'Fire Axe', 'axe', 'common', undefined, metal('#c9ced9', '#c9382c', '#c9382c'), true),
  tool('bat', 'Slugger', 'bat', 'common', coins(500)),
  tool('shovel', 'Scrap Shovel', 'shovel', 'common', coins(450)),
  tool('crowbar', 'Crowbar', 'crowbar', 'common', undefined, metal('#2f6fd0', '#2f6fd0', '#ff7924'), true),
  tool('gold-wrench', 'Gold Wrench', 'wrench', 'epic', coins(1600), metal('#ffbc1f', '#6d4a08', '#fff0b8')),
  tool('gold-hammer', 'Gold Hammer', 'hammer', 'legendary', gems(320), metal('#ffbc1f', '#2c2118', '#fff0b8')),
  tool('neon-katana', 'Neon Katana', 'katana', 'legendary', gems(800), metal('#5ff0ff', '#1f1c33', '#ff4fd8')),
  tool('crimson-katana', 'Crimson Edge', 'katana', 'legendary', gems(750), metal('#ff4a3a', '#17181e', '#ffd23f')),
  tool('ice-pick', 'Ice Pick', 'pickaxe', 'epic', coins(1500), metal('#bfeaff', '#2c5a80', '#5fd8ff')),
  tool('lava-axe', 'Lava Axe', 'axe', 'epic', gems(280), metal('#ff6a14', '#2a1712', '#ffd23f')),
  tool('candy-bat', 'Candy Slugger', 'bat', 'rare', coins(900), metal('#ffffff', '#ff5fa8', '#7ff0e0')),
  tool('toxic-bar', 'Toxic Bar', 'crowbar', 'rare', coins(950), metal('#9be01a', '#9be01a', '#17181e')),

  tracer('default', 'Standard', 'common', '#ff9a2e', '#fff3c4', undefined, true),
  tracer('aqua', 'Aqua', 'common', '#1fd0e8', '#e4fcff', coins(300)),
  tracer('lime', 'Lime', 'common', '#7ee01a', '#f2ffd0', coins(300)),
  tracer('rose', 'Rose', 'rare', '#ff4f9a', '#ffe0ee', coins(500)),
  tracer('violet', 'Violet', 'rare', '#9b4cff', '#eeddff', coins(500)),
  tracer('crimson', 'Red Streak', 'rare', '#ff2a2a', '#ffd0c4', coins(600)),
  tracer('snow', 'Snow', 'epic', '#cfe6ff', '#ffffff', coins(1100)),
  tracer('gold', 'Gold', 'epic', '#ffc21a', '#fff8d0', gems(180)),
  tracer('plasma', 'Plasma', 'legendary', '#ff2fd8', '#5ff0ff', gems(300)),
  tracer('shadow', 'Shadow', 'legendary', '#3a2260', '#b48cff', gems(300)),

  finisher('default', 'Scrap Burst', 'common', '#ff8a3c', '#ffb51a', undefined, true),
  finisher('frost', 'Frost Shatter', 'rare', '#8fe0ff', '#e8fbff', coins(700)),
  finisher('toxic', 'Toxic Pop', 'rare', '#9be01a', '#3f7a14', coins(700)),
  finisher('confetti', 'Confetti', 'epic', '#ff5fa8', '#7ff0e0', coins(1300)),
  finisher('royal', 'Royal Flash', 'epic', '#8b46d8', '#ffd23f', gems(220)),
  finisher('inferno', 'Firestorm', 'legendary', '#ff3a14', '#ffd23f', gems(350)),
  finisher('void', 'Void Collapse', 'legendary', '#2a0f4a', '#b45cff', gems(400)),
  finisher('goldrush', 'Gold Shower', 'legendary', '#ffc21a', '#fff0a0', gems(450)),

  skin('ruby', 'Ruby', 'striker', 'epic', striker('#9c0f2e', '#ff8aa0', '#ffd0da', '#2c0c16', '#ff4a6a', '#ffd0da'), gems(600)),
  skin('shark', 'Hammerhead', 'striker', 'rare', striker('#5f7894', '#e8eef6', '#e8eef6', '#26303c', '#ff3a2a', '#ffd0c4'), coins(1100)),
  skin('toxic-striker', 'Biohazard', 'striker', 'epic', striker('#22261c', '#9be01a', '#d6ff3d', '#12140e', '#d6ff3d', '#f6ffd0'), coins(1400)),
  skin('sunset', 'Sunset', 'striker', 'epic', striker('#ff5a4a', '#ffc23a', '#7a2c8c', '#3a1440', '#ffe45e'), coins(1500)),
  skin('galaxy', 'Galaxy', 'striker', 'legendary', striker('#141040', '#7a4cff', '#4fd8ff', '#0c0a24', '#7ff0ff', '#e4fcff'), gems(850)),
  skin('army-titan', 'Field Plate', 'titan', 'common', { HW_TitanGrey: '#5f6f3c', HW_PaintCharcoal: '#2a301c', HW_EyeCyan: '#ffd23f' }, coins(500)),
  skin('gold-titan', 'Gold Plate', 'titan', 'legendary', { HW_TitanGrey: '#e8a815', HW_PaintCharcoal: '#4a3408', HW_EyeCyan: '#fff4c0' }, gems(550)),
  skin('forest-hood', 'Woodland Hood', 'phantom', 'common', { HW_PaintPurple: '#2f5c34', HW_EyePurple: '#d6ff3d' }, coins(500)),
  skin('sun-volt', 'Sunbolt', 'volt', 'rare', { HW_PaintBlue: '#f5a50f', HW_PaintSky: '#fff0a0', HW_EyeCyan: '#ffffff' }, coins(800)),
  skin('violet-volt', 'Ultraviolet', 'volt', 'epic', { HW_PaintBlue: '#4a1f8c', HW_PaintSky: '#d05cff', HW_EyeCyan: '#ff8af0' }, gems(250)),
  skin('mint-jet', 'Mint Medic', 'jet', 'common', { HW_PaintOffWhite: '#d8f6ea', HW_PaintRed: '#1f9a74', HW_PaintCharcoal: '#17382c' }, coins(550)),
  skin('jade-knight', 'Jade Knight', 'knight', 'epic', { HW_PaintSteel: '#2f8a68', HW_PaintOffWhite: '#d8f6e0', HW_PaintRed: '#ffd23f' }, coins(1300)),
  skin('neon-astro', 'Neon Astronaut', 'astro', 'legendary', { HW_PaintOffWhite: '#23222e', HW_Gold: '#ff4fd8', HW_PaintOrange: '#2ff0ff', HW_PaintSky: '#c52fd8', HW_EyeCyan: '#7ff0ff' }, gems(500)),
  skin('blood-viking', 'Raider', 'viking', 'epic', { HW_PaintSteel: '#8e2420', HW_Wood: '#2c2118', HW_PaintOrange: '#e8e4da' }, coins(1400)),
  skin('jade-samurai', 'Jade Samurai', 'samurai', 'epic', { HW_PaintRed: '#1f7a5c', HW_Gold: '#ffd23f' }, gems(350)),

  weaponSkin('rip-frost', 'Frost Ripper', 'ripper', 'rare', '#6fc8ff', '#f2faff', coins(900), '#1c3048'),
  weaponSkin('rip-toxic', 'Toxic Ripper', 'ripper', 'epic', '#8fd01a', '#17181e', coins(1300), '#17181e'),
  weaponSkin('zip-night', 'Night Zipper', 'zipper', 'epic', '#2a3a78', '#7fd4ff', coins(1200), '#10162e'),
  weaponSkin('boom-army', 'Field Boomstick', 'boomstick', 'common', '#6a7a3a', '#c8b884', coins(600), '#2a301c'),
  weaponSkin('boom-royal', 'Royal Boomstick', 'boomstick', 'legendary', '#5a2bb0', '#ffd23f', gems(300), '#24104a'),
  weaponSkin('long-ember', 'Ember Longshot', 'longshot', 'epic', '#ff5a14', '#2a1c20', coins(1400)),
  weaponSkin('long-shadow', 'Shadow Longshot', 'longshot', 'legendary', '#17181e', '#8b46d8', gems(450), '#0c0c12'),
  weaponSkin('side-crimson', 'Crimson Sidekick', 'sidekick', 'common', '#c22030', '#f4e0e0', coins(500)),
  weaponSkin('tag-gold', 'Gold Tagger', 'tagger', 'epic', '#ffb51a', '#fff0b8', coins(1600), '#6d4a08'),
  weaponSkin('sting-candy', 'Candy Stinger', 'stinger', 'rare', '#ff5fa8', '#7ff0e0', coins(950), '#5b2c6f'),
  weaponSkin('haul-lava', 'Lava Hauler', 'hauler', 'legendary', '#e0300f', '#ffb51a', gems(400), '#2a1208'),
  weaponSkin('haul-frost', 'Frost Hauler', 'hauler', 'rare', '#7fc8f0', '#f2faff', coins(1000), '#1c3048'),

  wrap('lime', 'Lime Line', 'common', '#8fd01a', '#eaffc0', '#22300c', '#d6ff3d', coins(400)),
  wrap('slate', 'Slate', 'common', '#4a5468', '#aab4c8', '#20242e', '#35d2ff', coins(400)),
  wrap('sunset', 'Dusk Fade', 'rare', '#ff5a4a', '#ffc23a', '#3a1440', '#ffe45e', coins(750)),
  wrap('galaxy', 'Nebula', 'legendary', '#241a6a', '#7a4cff', '#0c0a24', '#7ff0ff', gems(380)),
  skin('celestial', 'Celestial', 'striker', 'mythic', striker('#f6f2ff', '#7a3cff', '#ffd84a', '#2a1a5c', '#7ff0ff', '#ffffff'), gems(1200)),
  weaponSkin('rip-mythic', 'Dragonfire Ripper', 'ripper', 'mythic', '#ff2a3a', '#ffd23f', gems(1100), '#2a0810'),
  weaponSkin('long-mythic', 'Starfall Longshot', 'longshot', 'mythic', '#5a2bff', '#e8f4ff', gems(1000), '#120a36'),
  tool('void-katana', 'Void Edge', 'katana', 'mythic', gems(950), metal('#b45cff', '#0c0618', '#5ff0ff')),
  tracer('prism', 'Prism', 'mythic', '#ff3d9a', '#7ff0ff', gems(900)),
  finisher('supernova', 'Supernova', 'mythic', '#ffffff', '#ff3d9a', gems(1000)),
  weaponSkin('eagle-gold', 'Gold Eagle', 'eagle', 'epic', '#ffb51a', '#fff0b8', coins(1800), '#6d4a08'),
  weaponSkin('eagle-snow', 'Snow Eagle', 'eagle', 'rare', '#e8f4ff', '#6aa8e0', coins(950), '#24405c'),
  weaponSkin('whisper-night', 'Midnight Whisper', 'whisper', 'rare', '#2a2f5c', '#7a8cff', coins(700), '#0c0e1c'),
  weaponSkin('thumper-toxic', 'Toxic Thumper', 'thumper', 'epic', '#7de81a', '#1c2a10', coins(1500), '#101808'),
  weaponSkin('buzz-lava', 'Molten Buzzsaw', 'buzzsaw', 'legendary', '#ff4a0f', '#ffd23f', gems(600), '#2a0c04'),
  weaponSkin('cannon-royal', 'Royal Cannon', 'cannon', 'epic', '#7a3cff', '#ffd84a', gems(320), '#1c0c40'),

  // Season 2, "Cold Front". None is sold: they come from its battle pass.
  skin('polar-ops', 'Polar Ops', 'striker', 'rare', striker('#e9f0f7', '#22314a', '#7fc4ff', '#22314a', '#35d2ff', '#d4f6ff')),
  skin('night-shift', 'Night Shift', 'striker', 'epic', striker('#101522', '#35f0c8', '#8a5cff', '#1c2336', '#35f0c8', '#dcfff6')),
  skin('northern-lights', 'Northern Lights', 'striker', 'mythic', striker('#0d2b3a', '#3dffa8', '#b06bff', '#081824', '#8affd0', '#ffffff')),
  skin('snow-plow', 'Snow Plow', 'titan', 'rare', { HW_TitanGrey: '#f0a11e', HW_PaintCharcoal: '#232a38', HW_EyeCyan: '#e8f8ff' }),
  skin('black-ice-titan', 'Black Ice Plate', 'titan', 'epic', { HW_TitanGrey: '#1d2c44', HW_PaintCharcoal: '#7fd4ff', HW_EyeCyan: '#dff6ff' }),
  skin('aurora-hood', 'Aurora Hood', 'phantom', 'epic', { HW_PaintPurple: '#0f6b5c', HW_EyePurple: '#c98aff' }),
  skin('storm-volt', 'Whiteout', 'volt', 'rare', { HW_PaintBlue: '#dbe8f5', HW_PaintSky: '#3f86e8', HW_EyeCyan: '#35d2ff' }),
  skin('rescue-jet', 'Mountain Rescue', 'jet', 'epic', { HW_PaintOffWhite: '#d8262c', HW_PaintRed: '#ffffff', HW_PaintCharcoal: '#2a0d10' }),
  skin('glacier-knight', 'Glacier Knight', 'knight', 'legendary', { HW_PaintSteel: '#a8dcf5', HW_PaintOffWhite: '#1f5a86', HW_PaintRed: '#1f5a86', HW_EyeAmber: '#e8fbff' }),
  skin('comet-astro', 'Comet', 'astro', 'legendary', { HW_PaintOffWhite: '#152043', HW_Gold: '#8fe4ff', HW_PaintOrange: '#ffffff', HW_PaintSky: '#35d2ff', HW_EyeCyan: '#e8fbff' }),
  wrap('permafrost', 'Permafrost', 'rare', '#5a9fd4', '#eef8ff', '#173452', '#bff0ff'),
  wrap('cocoa', 'Cocoa', 'common', '#6b4230', '#f2dfc4', '#2c1a12', '#ffb35a'),
  wrap('candy-cane', 'Candy Cane', 'epic', '#d8262c', '#ffffff', '#1f6b44', '#8affb0'),
  wrap('northern', 'Sky Ribbon', 'legendary', '#10384a', '#3dffa8', '#0a1420', '#b06bff'),
  weaponSkin('ar-glacier', 'Glacier Ripper', 'ripper', 'epic', '#9fdcff', '#ffffff', undefined, '#17365a'),
  weaponSkin('zip-aurora', 'Aurora Zipper', 'zipper', 'epic', '#1f9a7c', '#b06bff', undefined, '#0c1c2c'),
  weaponSkin('long-snowfall', 'Snowfall Longshot', 'longshot', 'legendary', '#f2f8ff', '#7fc4ff', undefined, '#2a3a54'),
  weaponSkin('sting-icicle', 'Icicle Stinger', 'stinger', 'rare', '#7fd4ff', '#eafaff', undefined, '#1c3048'),
  tool('frost-hammer', 'Frost Hammer', 'hammer', 'epic', undefined, metal('#bfeaff', '#1c3048', '#5fd8ff')),
  tool('candy-crowbar', 'Candy Crowbar', 'crowbar', 'rare', undefined, metal('#ffffff', '#d8262c', '#d8262c')),
  tracer('frostfire', 'Frostfire', 'epic', '#35b8ff', '#ffd9b0'),
  tracer('ribbon', 'Ribbon', 'legendary', '#3dffa8', '#d8b4ff'),
  finisher('snowburst', 'Snowburst', 'epic', '#ffffff', '#9fdcff'),
  finisher('skyfall', 'Sky Show', 'legendary', '#3dffa8', '#b06bff'),
];

/** Everything on sale takes its rarity from its price, so the ladder stays consistent. */
export const COSMETICS: readonly Cosmetic[] = CATALOGUE.map((c) => (c.price ? { ...c, rarity: tierOf(c.price) } : c));

export const cosmetic = (id: string) => COSMETICS.find((c) => c.id === id);

export type Reward = { kind: 'coins' | 'gems' | 'xp'; amount: number } | { kind: 'item'; id: string };

const c = (amount: number): Reward => ({ kind: 'coins', amount });
const g = (amount: number): Reward => ({ kind: 'gems', amount });
const x = (amount: number): Reward => ({ kind: 'xp', amount });
const item = (id: string): Reward => ({ kind: 'item', id });

const SEASON_1_FREE: readonly Reward[] = [
  c(100), item('skin:rust-bucket'), c(100), item('wrap:spray-blue'), x(250),
  c(150), item('emote:spin'), c(150), g(25), item('wrap:urban'),
  c(200), item('helmet:cat'), c(200), g(25), item('skin:lime-charge'),
  c(250), item('wrap:spray-orange'), c(250), item('skin:ember-viking'), g(50),
  c(300), item('wrap:blue-camo'), c(300), item('wrap:ember'), item('skin:blue-squad'),
];

const SEASON_1_PREMIUM: readonly Reward[] = [
  item('helmet:knight'), item('weapon:mp5-gold'), g(50), item('skin:crimson-hood'), item('emote:flip'),
  c(250), item('weapon:famas-tide'), g(50), item('wrap:red-camo'), item('skin:night-medic'),
  c(500), x(750), item('weapon:ump-violet'), c(500), item('skin:black-knight'),
  item('skin:frostbite'), item('wrap:crimson'), g(75), item('emote:victory'), c(750),
  item('wrap:camo'), item('skin:void-walker'), c(750), item('emote:dance'), item('skin:gold-champion'),
];

const SEASON_2_FREE: readonly Reward[] = [
  c(100), item('skin:polar-ops'), c(100), item('wrap:cocoa'), x(250),
  c(150), item('tracer:frostfire'), c(150), g(25), item('skin:snow-plow'),
  c(200), item('tool:candy-crowbar'), c(200), g(25), item('skin:storm-volt'),
  c(250), item('weapon:sting-icicle'), c(250), item('wrap:permafrost'), g(50),
  c(300), item('finisher:snowburst'), c(300), item('wrap:candy-cane'), item('skin:aurora-hood'),
];

const SEASON_2_PREMIUM: readonly Reward[] = [
  item('skin:black-ice-titan'), c(200), g(50), item('weapon:zip-aurora'), item('tool:frost-hammer'),
  c(250), item('skin:rescue-jet'), g(50), item('wrap:northern'), x(750),
  c(500), item('skin:glacier-knight'), g(50), c(500), item('tracer:ribbon'),
  c(500), item('weapon:long-snowfall'), g(75), c(750), item('skin:comet-astro'),
  c(750), item('finisher:skyfall'), c(750), g(150), item('skin:northern-lights'),
];

export interface Season {
  number: number;
  name: string;
  /** The reward for reaching each tier, from tier 1. Tiers are counted from the season's start. */
  free: readonly Reward[];
  /** The premium track, for those who have unlocked it with gems. */
  premium: readonly Reward[];
  /** Given the moment the premium track is unlocked. */
  instant: readonly string[];
}

/** Every season there has been, oldest first. The last is the one running now. */
export const SEASONS: readonly Season[] = [
  { number: 1, name: 'Scrapyard Ops', free: SEASON_1_FREE, premium: SEASON_1_PREMIUM, instant: ['skin:gold-guard', 'weapon:ar-sunset', 'emote:cheer'] },
  { number: 2, name: 'Cold Front', free: SEASON_2_FREE, premium: SEASON_2_PREMIUM, instant: ['skin:night-shift', 'weapon:ar-glacier', 'emote:float'] },
];

export const SEASON = SEASONS[SEASONS.length - 1]!;
export const PASS_REWARDS = SEASON.free;
export const PREMIUM_REWARDS = SEASON.premium;

/** Unlocked once each season with gems, which are only ever earned by playing. Looks and levelling speed only. */
export const PREMIUM = {
  price: { currency: 'gems', amount: 750 } as Price,
  /** Extra share of XP from playing. */
  xpBonus: 0.5,
  instant: SEASON.instant,
};

export const XP_PER_LEVEL = 500;

/** Things you do that count toward challenges, coins and levels. */
export type Activity = 'matches' | 'eliminations' | 'wins' | 'broken' | 'pickups' | 'rides';

export interface Quest {
  id: Activity;
  name: string;
  goal: number;
  reward: Reward;
}

export const QUESTS: readonly Quest[] = [
  { id: 'matches', name: 'Play 3 matches', goal: 3, reward: c(100) },
  { id: 'eliminations', name: 'Get 10 eliminations', goal: 10, reward: c(150) },
  { id: 'wins', name: 'Win 1 match', goal: 1, reward: g(25) },
];

/** Coins and XP for each thing done. */
export const ACTIVITY_PAY: Record<Activity, { coins: number; xp: number }> = {
  matches: { coins: 60, xp: 200 },
  eliminations: { coins: 10, xp: 60 },
  wins: { coins: 120, xp: 300 },
  broken: { coins: 5, xp: 20 },
  pickups: { coins: 2, xp: 10 },
  rides: { coins: 3, xp: 15 },
};

/** Sets sold together for less than their parts. */
export const BUNDLES: readonly { id: string; name: string; items: string[]; price: Price }[] = [
  { id: 'bundle:elite', name: 'Elite Pack', items: ['skin:elite', 'weapon:ar-elite', 'emote:flex'], price: gems(1200) },
  { id: 'bundle:cyber', name: 'Cyber set', items: ['skin:neon-racer', 'wrap:neon'], price: gems(800) },
  { id: 'bundle:ninja', name: 'Ninja Pack', items: ['skin:shadow-samurai', 'tool:neon-katana', 'tracer:shadow'], price: gems(1100) },
  { id: 'bundle:builder', name: 'Builder Pack', items: ['tool:hammer', 'tool:gold-wrench', 'tool:toxic-bar'], price: coins(2800) },
  { id: 'bundle:frost', name: 'Frost Pack', items: ['skin:arctic', 'weapon:long-frost', 'finisher:frost'], price: coins(2800) },
  { id: 'bundle:party', name: 'Party Pack', items: ['emote:bounce', 'emote:headbang', 'emote:robot'], price: coins(1000) },
  { id: 'bundle:molten', name: 'Molten Pack', items: ['skin:molten', 'weapon:boom-lava', 'emote:slam'], price: gems(1300) },
];
/** Swapping coins and gems. Going there and back always loses a little. */
export const EXCHANGES: readonly { id: string; pay: Price; get: Price }[] = [
  { id: 'coins-small', pay: gems(50), get: coins(400) },
  { id: 'coins-medium', pay: gems(200), get: coins(1800) },
  { id: 'coins-large', pay: gems(500), get: coins(5000) },
  { id: 'gems-small', pay: coins(1000), get: gems(100) },
  { id: 'gems-medium', pay: coins(5000), get: gems(500) },
  { id: 'gems-large', pay: coins(12000), get: gems(1200) },
];

/** Free once a day. */
export const DAILY_GIFT = { coins: 150, gems: 15 } as const;

export const WELCOME_GIFT = { coins: 600, gems: 50 } as const;

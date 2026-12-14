export type ItemKind = 'health' | 'shield' | 'speed' | 'jump' | 'damage' | 'refresh' | 'golden' | 'ammo' | 'armor' | 'frag' | 'flash' | 'smoke';
export type StationKind = 'healing' | 'ammo' | 'weapon';
export type BoostKind = 'speed' | 'jump' | 'damage' | 'armor';

export interface ItemConfig {
  name: string;
  /** Message shown on pickup. */
  note: string;
  model: string;
  color: string;
  /** Seconds before it reappears. */
  respawn: number;
}

/** From the owner's "Items & Utilities" reference sheet. */
export const ITEMS: Record<ItemKind, ItemConfig> = {
  health: { name: 'Health pack', note: '+25 health', model: 'hw_item_health', color: '#4BE04B', respawn: 20 },
  shield: { name: 'Shield', note: '+35 shield', model: 'hw_item_shield', color: '#3AA8FF', respawn: 25 },
  speed: { name: 'Speed boost', note: '25% faster for 8 s', model: 'hw_item_speed', color: '#E6FF2E', respawn: 30 },
  jump: { name: 'Jump boost', note: 'Higher jumps for 8 s', model: 'hw_item_jump', color: '#B24BFF', respawn: 30 },
  damage: { name: 'Damage boost', note: '25% more damage for 8 s', model: 'hw_item_damage', color: '#FF3B30', respawn: 45 },
  refresh: { name: 'Ability refresh', note: 'Not placed on any map yet', model: 'hw_item_refresh', color: '#24CEDD', respawn: 30 },
  frag: { name: 'Frag grenades', note: '3 frags. Q to throw', model: 'hw_grenade_frag', color: '#FF5A2E', respawn: 25 },
  flash: { name: 'Flash grenades', note: '3 flash grenades. Q to throw', model: 'hw_grenade_impulse', color: '#35D2FF', respawn: 25 },
  smoke: { name: 'Smoke grenades', note: '3 smoke. Q to throw', model: 'hw_grenade_smoke', color: '#C9D2E0', respawn: 25 },
  golden: { name: 'Overlord helmet', note: '+25% speed and damage for 15 s', model: 'hw_item_golden', color: '#FFB814', respawn: 60 },
  ammo: { name: 'Ammo pack', note: 'Ammo refilled', model: 'hw_item_ammo', color: '#FF7A1E', respawn: 20 },
  armor: { name: 'Armor', note: '20% less damage for 10 s', model: 'hw_item_armor', color: '#AEB8C6', respawn: 35 },
};

export const STATIONS: Record<StationKind, { name: string; model: string; color: string }> = {
  healing: { name: 'Healing station', model: 'hw_station_healing', color: '#24CEDD' },
  ammo: { name: 'Ammo station', model: 'hw_station_ammo', color: '#FFB814' },
  weapon: { name: 'Weapon station', model: 'hw_station_weapon', color: '#B24BFF' },
};

export const ITEM_RULES = {
  maxHealth: 100,
  maxShield: 35,
  healthRestore: 25,
  shieldAmount: 35,
  overlordDuration: 15,
  speedDuration: 8,
  jumpDuration: 8,
  damageDuration: 8,
  armorDuration: 10,
  speedFactor: 1.25,
  jumpFactor: 1.3,
  damageFactor: 1.25,
  armorFactor: 0.8,
  healPerSecond: 12,
  ammoStationCooldown: 15,
  /** Seconds a pickup dropped by a crate stays. */
  dropLifetime: 20,
  destructibleRespawn: 30,
  crateHealth: 50,
  /** A locked crate: two swings of the right tool. It stays open this long. */
  chestHealth: 70,
  chestRespawn: 45,
  barrelHealth: 25,
  barrelRadius: 6.5,
  barrelDamage: 70,
  /** Camera kick that drifts back after you stop firing: share of the kick, and radians per second. */
  recoilRecovery: 0.65,
  recoilRecoveryRate: 0.12,
  ziplineSpeed: 17,
  ziplineReach: 2.2,
  /** Cable height above the line between the two ends, as drawn. */
  zipCableHeight: 3.05,
  /** Hopping on part-way: how close to the cable, sideways and below, your feet must be. */
  zipGrabSide: 2.5,
  zipGrabBelow: 5.5,
  zipGrabAbove: 1,
  /** Seconds to swing from where you grabbed onto the line. */
  zipGrabTime: 0.2,
} as const;

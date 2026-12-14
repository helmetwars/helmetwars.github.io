import { ABILITIES, GRENADES, HELMETS, LOADOUT_OPTIONS, SWAP_ABILITIES, WEAPONS, cosmetic, killLabel, shotDamage, type GrenadeKind, type WeaponConfig, type WeaponId } from '@helmet-wars/shared';
import { useState } from 'react';
import { Icon } from '../icons';
import { Picture, type MenuProps } from './common';

const ORDER: readonly WeaponId[] = LOADOUT_OPTIONS.flat();

const FILTERS: [WeaponConfig['category'] | 'all' | 'grenades', string][] = [
  ['all', 'All'], ['grenades', 'Grenades'], ['rifle', 'Rifles'], ['smg', 'SMGs'], ['shotgun', 'Shotguns'], ['sniper', 'Snipers'], ['pistol', 'Pistols'], ['lmg', 'Heavy'], ['rpg', 'RPGs'],
];

const degrees = (radians: number) => (radians * 180) / Math.PI;

/** Bars from 0 to 1, worked out from the numbers the game really uses, so they cannot drift apart. */
function ratings(w: WeaponConfig): [string, number][] {
  return [
    ['Damage', Math.sqrt(shotDamage(w) / WEAPONS.longshot.damage)],
    ['Fire Rate', Math.sqrt(WEAPONS.zipper.fireInterval / w.fireInterval)],
    ['Range', Math.sqrt(w.falloffStart / WEAPONS.longshot.falloffStart)],
    ['Control', 1 / (1 + 0.5 * degrees(w.recoilPitch + w.recoilYaw) + 0.15 * degrees(w.movementSpread))],
  ];
}

export function ArmoryPage({ settings, change }: MenuProps) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>('all');
  const paint = cosmetic(settings.wrap)?.paint;
  const own = HELMETS[settings.helmet].ability;
  const choices = ['' as const, ...SWAP_ABILITIES];

  return (
    <>
      <div className="armory-title">
        <h1 className="display">Armory</h1>
        <p className="display">All weapons available in Helmet Wars.</p>
      </div>
      <div className="ability-pick" role="radiogroup" aria-label="Ability on X">
        <b className="display">
          Ability <small>key X</small>
        </b>
        {choices.map((id) => {
          const ability = ABILITIES[id || own];
          return (
            <button key={id || 'own'} role="radio" aria-checked={settings.ability === id} title={ability.note} onClick={() => change({ ability: id })}>
              <span className="display">{ability.name}</span>
              <small>{id ? 'New · Season 2' : `${HELMETS[settings.helmet].name}'s own`}</small>
            </button>
          );
        })}
        <p>{ABILITIES[settings.ability || own].note}</p>
      </div>
      <div className="filters" role="tablist">
        {FILTERS.map(([id, label]) => (
          <button key={id} role="tab" className="display" aria-selected={filter === id} onClick={() => setFilter(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="rack">
        {ORDER.filter((id) => filter === 'all' || WEAPONS[id].category === filter).map((id) => {
          const weapon = WEAPONS[id];
          const sidearm = weapon.category === 'pistol';
          const slot = sidearm ? 1 : 0;
          const chosen = settings.loadout[slot] === id;
          return (
            <button
              key={id}
              className={sidearm ? 'arm sidearm' : 'arm'}
              aria-pressed={chosen}
              title={`${killLabel(weapon)} to eliminate · ${weapon.magazine} rounds · click to equip on key ${slot + 1}`}
              onClick={() => change({ loadout: settings.loadout.map((now, i) => (i === slot ? id : now)) })}
            >
              {chosen && (
                <i className="chosen">
                  <Icon name="check" />
                </i>
              )}
              {sidearm && <em className="display">Sidearm · key 2</em>}
              <Picture look={{ weapon: id, paint }} />
              <span className="label">
                <b className="display">{weapon.name}</b>
                <small className="display">{weapon.kind}</small>
              </span>
              <dl>
                {ratings(weapon).map(([name, value]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd role="meter" aria-label={name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1, value) * 100)}>
                      <i style={{ width: `${Math.round(Math.min(1, value) * 100)}%` }} />
                    </dd>
                  </div>
                ))}
              </dl>
            </button>
          );
        })}
        {(filter === 'all' || filter === 'grenades') && (
          <section className="armory-grenades">
            <h2 className="display">Grenades</h2>
            <p>Press Q to throw. Everyone starts each life with one of each.</p>
            <div className="grenade-rack">
              {(Object.keys(GRENADES) as GrenadeKind[]).map((kind) => {
                const g = GRENADES[kind];
                return (
                  <div key={kind} className="grenade-card" style={{ '--grenade': g.color } as React.CSSProperties}>
                    <b className="display">{g.name}</b>
                    <small>{g.note}</small>
                    <span className="grenade-key display">Q</span>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </>
  );
}

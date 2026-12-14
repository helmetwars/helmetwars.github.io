import { ABILITIES, COSMETICS, HELMETS, LOADOUT_OPTIONS, WEAPONS, cosmetic, killLabel, type Cosmetic, type WeaponId } from '@helmet-wars/shared';
import { useEffect, useState } from 'react';
import { Icon } from '../icons';
import { ItemArt, Picture, Rail, Title, describe, equip, equipped, owns, previewOf, sourceOf, unequip, type MenuProps } from './common';

type Section = 'helmet' | 'skins' | 'weapon' | 'emotes' | 'tools' | 'effects';

export function LockerPage(props: MenuProps) {
  const { settings, change, profile, open, preview } = props;
  const [section, setSection] = useState<Section>('helmet');
  /** The item being looked at; empty shows what is equipped. */
  const [picked, setPicked] = useState('');
  useEffect(() => () => preview(null), [preview]);

  // With nothing picked, the details show what you have equipped in this section.
  const worn = { helmet: `helmet:${settings.helmet}`, skins: settings.skins[settings.helmet] || `helmet:${settings.helmet}`, weapon: settings.weaponSkins[settings.loadout[0]!] || settings.wrap, emotes: settings.emote, tools: settings.tool, effects: settings.tracer }[section];
  const item = cosmetic(picked) ?? cosmetic(worn) ?? cosmetic(`helmet:${settings.helmet}`)!;
  const have = owns(profile.wallet, item.id);
  const look = (next: Cosmetic) => {
    setPicked(next.id);
    preview(previewOf(next));
  };
  const original = () => {
    setPicked('');
    preview(null);
    change(section === 'weapon' ? { wrap: '', weaponSkins: {} } : { skins: { ...settings.skins, [settings.helmet]: undefined } });
  };

  const shelf =
    section === 'helmet'
      ? COSMETICS.filter((c) => c.type === 'helmet')
      : section === 'skins'
        ? COSMETICS.filter((c) => c.type === 'skin' && c.helmet === settings.helmet)
        : section === 'weapon'
        ? COSMETICS.filter((c) => c.type === 'wrap' || c.type === 'weapon')
        : section === 'emotes'
          ? COSMETICS.filter((c) => c.type === 'emote')
          : section === 'tools'
            ? COSMETICS.filter((c) => c.type === 'tool')
            : COSMETICS.filter((c) => c.type === 'tracer' || c.type === 'finisher');
  const paint = cosmetic(settings.wrap)?.paint;

  return (
    <>
      <Title name="Locker" note="Customize your helmet, weapon and style." />
      <Rail<Section>
        value={section}
        pick={(next) => {
          setSection(next);
          setPicked('');
          preview(null);
        }}
        options={[['helmet', 'Helmet', 'helmet'], ['skins', 'Skins', 'star'], ['weapon', 'Weapon', 'gun'], ['emotes', 'Emotes', 'sparkle'], ['tools', 'Tools', 'pickaxe'], ['effects', 'Effects', 'flag']]}
      />

      <aside className="detail">
        <h2 className="display">{item.name}</h2>
            {item.type === 'skin' && <p className="skin-for">for {HELMETS[item.helmet!].name}</p>}
            <span className={`rarity ${item.rarity}`}>{item.rarity}</span>
            <p>
              {describe(item)}
              {item.type === 'helmet' && ` Ability on X: ${ABILITIES[HELMETS[item.helmet!].ability].name}. ${ABILITIES[HELMETS[item.helmet!].ability].note}`}
            </p>
            {item.id === 'helmet:striker' && equipped(settings, item) ? (
              // The default helmet has nothing to fall back to, so there is no Unequip.
              <span className="worn-badge display">
                <Icon name="check" /> Equipped
              </span>
            ) : have ? (
              <button className="secondary display" onClick={() => change(equipped(settings, item) ? unequip(settings, item) : equip(settings, item))}>
                {equipped(settings, item) ? (
                  <>
                    <Icon name="check" /> Unequip
                  </>
                ) : (
                  'Equip'
                )}
              </button>
            ) : sourceOf(item) === 'ended' ? (
              <span className="worn-badge display">
                <Icon name="lock" /> Past season reward
              </span>
            ) : (
              <button className="primary display" onClick={() => open(sourceOf(item) === 'shop' ? 'shop' : 'pass')}>
                <Icon name="lock" /> Get it in the {sourceOf(item) === 'shop' ? 'shop' : 'pass'}
              </button>
            )}
      </aside>

      <section className="shelf-row">
        <h3 className="display">{{ helmet: 'Helmets', skins: `Skins for ${HELMETS[settings.helmet].name}`, weapon: 'Wraps and skins', emotes: 'Emotes (B in a match)', tools: 'Tools (V in a match)', effects: 'Trails and effects' }[section]}</h3>
        <div>
          {section === 'weapon' && (
            <button className="tile" aria-pressed={!settings.wrap && !Object.values(settings.weaponSkins).some(Boolean)} onClick={original}>
              <Picture look={{ weapon: settings.loadout[0] }} />
              <small>Original</small>
            </button>
          )}
          {section === 'skins' && (
            <button className="tile" aria-pressed={!settings.skins[settings.helmet]} onClick={original}>
              <Picture look={{ helmet: settings.helmet }} />
              <small>Original</small>
            </button>
          )}
          {shelf.map((next) => (
            <button
              key={next.id}
              className={owns(profile.wallet, next.id) ? `tile tier ${next.rarity}` : `tile tier ${next.rarity} locked`}
              aria-pressed={equipped(settings, next)}
              aria-current={item.id === next.id}
              title={next.name}
              // Picking a tile only shows it; the Equip or Unequip button below changes what you wear.
              onClick={() => look(next)}
            >
              <ItemArt item={next} />
              {!owns(profile.wallet, next.id) && <Icon name="lock" />}
              {next.type !== 'emote' && <small>{next.name}</small>}
            </button>
          ))}
        </div>
      </section>

      <section className="shelf-row weapons">
        <h3 className="display">
          Weapon <em>(loadout)</em>
        </h3>
        <div>
          {LOADOUT_OPTIONS.flatMap((options, slot) => options.map((id: WeaponId) => (
            <button
              key={id}
              className="tile gun"
              aria-pressed={settings.loadout[slot] === id}
              title={`${WEAPONS[id].name}: ${killLabel(WEAPONS[id])} to eliminate, key ${slot + 1}`}
              onClick={() => change({ loadout: settings.loadout.map((now, i) => (i === slot ? id : now)) })}
            >
              <em className="slot">{slot === 0 ? 'Main' : 'Sidearm'}</em>
              <Picture look={{ weapon: id, paint }} />
              <b className="display">{WEAPONS[id].name}</b>
              <small>{killLabel(WEAPONS[id])}</small>
            </button>
          )))}
        </div>
      </section>
    </>
  );
}

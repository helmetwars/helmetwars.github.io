import { ABILITIES, COSMETICS, HELMETS, LOADOUT_OPTIONS, LOCKS, MAPS, WEAPONS, cosmetic, killLabel, type WeaponId } from '@helmet-wars/shared';
import { useEffect, useState } from 'react';
import { REDEPLOY_DELAY, type Downed } from '../game/core/Game';
import { loadProfile } from '../game/core/progress';
import type { Settings } from '../game/core/settings';
import { Icon } from './icons';
import { Invite } from './Invite';
import { Picture, equip, equipped, owns, type MenuProps } from './menu/common';

interface Props {
  down: Downed;
  switchTeam(): void;
  settings: Settings;
  change: MenuProps['change'];
  deploy(): void;
  leave(): void;
  skip(): void;
  /** Opens settings over this screen. */
  menu(): void;
  /** The menu is open on top, so keys are not for this screen. */
  covered: boolean;
  /** The room's code, online. */
  code?: string;
  /** Follow another player while you wait; returns who, or nothing when there is nobody. */
  watch(on: boolean): string | null;
}

/** Shown when you are eliminated: change weapon for the next life, and come back when ready. */
export function Redeploy({ down, settings, change, deploy, leave, switchTeam, watch, skip, menu, covered, code }: Props) {
  /** The replay of your elimination plays first. */
  const [replaying, setReplaying] = useState(!!down.replay);
  useEffect(() => {
    if (!down.replay) return;
    const timer = setTimeout(() => setReplaying(false), down.replay * 1000);
    return () => clearTimeout(timer);
  }, [down.replay]);
  const end = () => {
    skip();
    setReplaying(false);
  };
  /** Who you are watching, if anyone. */
  const [watching, setWatching] = useState<string | null>(null);
  const [helmets] = useState(() => {
    const { wallet } = loadProfile();
    return COSMETICS.filter((c) => c.type === 'helmet' && owns(wallet, c.id));
  });
  const [tools] = useState(() => {
    const { wallet } = loadProfile();
    return COSMETICS.filter((c) => c.type === 'tool' && owns(wallet, c.id));
  });
  const [left, setLeft] = useState(REDEPLOY_DELAY);
  useEffect(() => {
    const from = performance.now();
    const timer = setInterval(() => setLeft(Math.max(0, REDEPLOY_DELAY - (performance.now() - from) / 1000)), 100);
    return () => clearInterval(timer);
  }, []);
  const primaries = LOADOUT_OPTIONS[0]!;
  const choose = (id: WeaponId) => change({ loadout: [id, settings.loadout[1]!] });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || covered) return;
      if (replaying) {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          end();
        }
        return;
      }
      const pick = primaries[Number(e.key) - 1];
      if (pick) choose(pick);
      if (e.code !== 'Enter' && e.code !== 'Space') return;
      e.preventDefault();
      deploy();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const paint = cosmetic(settings.wrap)?.paint;

  if (replaying) {
    return (
      <div className="watching">
        <p className="display">
          Replay: how <b>{down.by}</b> got you
        </p>
        <button className="secondary display" onClick={end}>
          Skip
        </button>
      </div>
    );
  }

  if (watching) {
    return (
      <div className="watching">
        <p className="display">
          Watching <b>{watching}</b>
        </p>
        <button className="secondary display" onClick={() => setWatching(watch(true))}>
          Next player
        </button>
        <button
          className="secondary display"
          onClick={() => {
            watch(false);
            setWatching(null);
          }}
        >
          Back
        </button>
        <button className="primary display" onClick={deploy}>
          <Icon name="play" /> Respawn
        </button>
      </div>
    );
  }

  return (
    <div className="redeploy">
      <div className="fallen">
        <span className="skull">
          <Icon name="skull" />
        </span>
        <h2 className="display">Eliminated</h2>
        <p className="killer display">
          Killed by <Picture look={{ helmet: down.helmet }} /> <b>{down.by}</b>
        </p>
      </div>

      <div className="swaps">
        {!down.fixed && (
          <section className="swap">
            <h3 className="display">
              Change weapon <small>(for next respawn)</small>
              <span className="sidearms">
                Key 2
                {LOADOUT_OPTIONS[1]!.map((id) => (
                  <button key={id} aria-pressed={settings.loadout[1] === id} onClick={() => change({ loadout: [settings.loadout[0]!, id] })}>
                    {WEAPONS[id].name}
                  </button>
                ))}
              </span>
            </h3>
            <div>
              {primaries.map((id, i) => (
                <button key={id} aria-pressed={settings.loadout[0] === id} onClick={() => choose(id)}>
                  <em>{i + 1}</em>
                  <Picture look={{ weapon: id, paint }} />
                  <b className="display">{WEAPONS[id].name}</b>
                  <small>{killLabel(WEAPONS[id])}</small>
                  {settings.loadout[0] === id && <Icon name="check" />}
                </button>
              ))}
            </div>
          </section>
        )}
        <section className="swap helmets">
          <h3 className="display">
            Change helmet <small>(and ability)</small>
          </h3>
          <div>
            {helmets.map((item) => (
              <button key={item.id} aria-pressed={equipped(settings, item)} title={item.name} onClick={() => change(equip(settings, item))}>
                <Picture look={{ helmet: item.helmet!, paint: cosmetic(settings.skins[item.helmet!] ?? '')?.paint }} />
                <small>{ABILITIES[settings.ability || HELMETS[item.helmet!].ability].name}</small>
              </button>
            ))}
          </div>
        </section>
        <section className="swap tools">
          <h3 className="display">
            Change tool <small>(and the crates it opens)</small>
          </h3>
          <div>
            {tools.map((item) => {
              const lock = Object.values(LOCKS).find((l) => l.tools.includes(item.tool!))!;
              return (
                <button key={item.id} aria-pressed={settings.tool === item.id} title={`${item.name} opens the ${lock.name.toLowerCase()}`} onClick={() => change({ tool: item.id })}>
                  <b>{item.name}</b>
                  <small style={{ color: lock.color }}>{lock.name}</small>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      <aside className="respawn">
        {code && <Invite code={code} />}
        <h3 className="display">{left > 0 ? 'Respawn in' : 'Ready'}</h3>
        <div className="ring">
          <svg viewBox="0 0 100 100">
            <circle r="42" cx="50" cy="50" />
            <circle r="42" cx="50" cy="50" pathLength="1" strokeDasharray={`${1 - left / REDEPLOY_DELAY} 1`} />
          </svg>
          <strong className="display">{left.toFixed(1)}s</strong>
        </div>
        <p>(You can respawn anytime)</p>
        <button className="primary display" onClick={deploy}>
          <Icon name="play" /> Respawn now
        </button>
        {down.teams && (
          <button className="secondary display" onClick={switchTeam}>
            Switch team
          </button>
        )}
        <button className="secondary display" onClick={() => setWatching(watch(true))}>
          Watch others
        </button>
        <button className="secondary display" onClick={menu}>
          <Icon name="settings" /> Settings
        </button>
        <button className="secondary display leave" onClick={leave}>
          Leave match
        </button>
      </aside>
      <span className="place display">
        <Icon name="pin" /> {MAPS[down.map ?? 'scrapyard'].name}
      </span>
    </div>
  );
}

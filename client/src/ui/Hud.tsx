import { GRENADE_RULES, HELMETS, NO_KILL_LIMIT, WEAPONS, type AbilityId, type WeaponId } from '@helmet-wars/shared';
import { useEffect, useState, type CSSProperties } from 'react';
import { FLAIR } from '../game/player/emotes';
import type { BattleState, HudState } from '../game/core/Game';
import { PORTRAIT } from '../game/player/portrait';
import { sideColor } from '../game/core/teams';
import { TOUCH } from '../game/core/touch';
import { Icon, type IconName } from './icons';
import { Minimap } from './Minimap';
import { Picture } from './menu/common';
import { Scope } from './Scope';

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** The clock and the score to beat at the top, and who eliminated whom in the corner. */
function Score({ battle }: { battle: BattleState }) {
  const you = battle.players.find((p) => p.you)!;
  // Without teams: your score against the best of the others (points on the hill, otherwise kills).
  const rival = battle.players.find((p) => !p.you)?.score ?? 0;
  const [ours, theirs] = battle.teams ?? [you.score, rival];
  // With more than two sides, the second number is the best of the other sides.
  const hill = battle.mode === 'hill' || battle.mode === 'heist';
  const points = battle.mode === 'heist' ? 'Banked' : 'Points';
  return (
    <>
      <div className={battle.team === null ? 'matchbar' : `matchbar side-${battle.team}`} style={battle.team === null || battle.team < 2 ? undefined : { ['--ours' as string]: sideColor(battle.team) }} title={battle.scoreLimit >= NO_KILL_LIMIT ? 'Most kills when time runs out' : `First to ${battle.scoreLimit}`}>
        {/* Two team scores only mean something in team modes; free for all shows the clock alone. */}
        {battle.teams && <em className="ours">{ours}</em>}
        <b className="display">{clock(battle.seconds)}</b>
        {battle.teams && <em className="theirs">{theirs}</em>}
      </div>
      {!battle.teams && (
        <table className="tally">
          <thead>
            <tr>
              <th>Player</th>
              {hill && <th>{points}</th>}
              <th>Kills</th>
            </tr>
          </thead>
          <tbody>
            {battle.players.map((p, i) => (
              <tr key={i} className={p.you ? 'you' : ''}>
                <td>{p.name}</td>
                {hill && <td>{p.score}</td>}
                <td>{p.kills}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <ul className="feed">
        {battle.feed.slice(-3).map((entry) => (
          <li key={entry.id} className={entry.yours ? 'yours' : ''}>
            <b>{entry.killer}</b>
            <i>
              {entry.weapon && <Picture look={{ weapon: entry.weapon }} />}
              {entry.weapon ? WEAPONS[entry.weapon].name : entry.melee ? 'Tool' : 'Blast'}
            </i>
            <span>{entry.victim}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** The health bar is cut in blocks of this much. */
const BLOCK = 25;

const ABILITY_ICON: Record<AbilityId, IconName> = { dash: 'dash', shield: 'shield', cloak: 'ghost', shock: 'bolt', boost: 'rocket', mend: 'heart', rush: 'clock', leap: 'next' };

/** Green while healthy, amber when hurt, red when nearly gone. */
// Prefixed names: "hurt" alone is already the damage direction marker.
const healthTone = (share: number) => (share > 0.6 ? 'health-good' : share > 0.3 ? 'health-hurt' : 'health-critical');

/** Cracks drawn over your helmet portrait, more of them the lower your health. */
const CRACKS = [
  'M70 2 L62 22 L72 34 L64 46 M62 22 L50 28',
  'M2 48 L22 52 L30 66 L48 70 M22 52 L20 38 L8 30 M30 66 L24 84',
  'M98 62 L78 64 L66 76 L68 98 M78 64 L72 50 L84 36 M66 76 L50 82 L44 98 M50 28 L36 14',
];

function Cracks({ health, max }: { health: number; max: number }) {
  const share = health / max;
  const level = share <= 0.25 ? 3 : share <= 0.5 ? 2 : share <= 0.75 ? 1 : 0;
  if (!level) return null;
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      {CRACKS.slice(0, level).map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  );
}

export function Hud({ hud, onAirdrop }: { hud: HudState; onAirdrop?: (gun: WeaponId) => void }) {
  const [largeMap, setLargeMap] = useState(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.code === 'KeyM' && !e.repeat && setLargeMap((open) => !open);
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const active = hud.weapons.find((w) => w.active)!;
  const { grenade, ability, decoy } = hud;
  const tone = healthTone(hud.health / hud.maxHealth);
  return (
    <>
      <Minimap state={hud.map} large={largeMap} />
      {hud.battle && <Score battle={hud.battle} />}
      {hud.goal && (
        <div className="goal">
          {hud.goal.boss && (
            <span className="boss">
              <b className="display">{hud.goal.boss.name}</b>
              <i>
                <s style={{ width: `${hud.goal.boss.share * 100}%` }} />
              </i>
            </span>
          )}
          <p>{hud.goal.text}</p>
          {hud.goal.heist && (
            <div className="heist">
              <span>
                Carrying <b>{hud.goal.heist.carried}</b>
                {hud.goal.heist.value > hud.goal.heist.carried && <> (worth {hud.goal.heist.value})</>}
              </span>
              <span>
                Banked <b>{hud.goal.heist.banked}</b>
              </span>
              {hud.goal.heist.to && (
                <span className="way">
                  <i style={{ rotate: `${hud.goal.heist.to.bearing}rad` }}>▲</i> {hud.goal.heist.to.metres} m
                </span>
              )}
              {hud.goal.heist.carried > 0 && <span className="burn"><kbd>G</kbd> burn top</span>}
              {hud.goal.heist.warlord && <span className="warlord">{hud.goal.heist.warlord}</span>}
              {hud.goal.heist.banking > 0 && (
                <em>
                  <s style={{ width: `${hud.goal.heist.banking * 100}%` }} />
                </em>
              )}
            </div>
          )}
        </div>
      )}
      {hud.airdrop && (
        <div className="airdrop-pick">
          <small className="display">Airdrop · choose one</small>
          <div>
            {hud.airdrop.map((gun) => (
              <button key={gun} type="button" onClick={() => onAirdrop?.(gun)}>
                <b className="display">{WEAPONS[gun].name}</b>
                <span>{WEAPONS[gun].kind}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {hud.lesson && (
        <div className="lesson">
          <small>
            {hud.lesson.step > hud.lesson.total ? 'Tutorial' : `Tutorial · step ${hud.lesson.step} of ${hud.lesson.total}`}
          </small>
          <b className="display">{hud.lesson.title}</b>
          <p>{hud.lesson.text}</p>
          <span className="bar">
            <i style={{ width: `${hud.lesson.share * 100}%` }} />
          </span>
          {hud.lesson.step <= hud.lesson.total && !TOUCH && (
            <em>
              <kbd>N</kbd> skip this step
            </em>
          )}
        </div>
      )}
      {hud.scope && <Scope scope={hud.scope} />}
      {!hud.overview && !hud.scope && !hud.toolsOnly && (
        <div className={`crosshair ${hud.weapon}`}>
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
      {hud.health <= hud.maxHealth / 4 && <div className="low-edge" />}
      {!hud.overview && !hud.scope && (
        <div className={hud.health <= hud.maxHealth / 4 ? 'portrait low' : 'portrait'} style={{ left: PORTRAIT.left, bottom: PORTRAIT.bottom, width: PORTRAIT.size, height: PORTRAIT.size }}>
          <Cracks health={hud.health} max={hud.maxHealth} />
        </div>
      )}
      {!hud.toolsOnly && !hud.overview && hud.ammo + hud.reserve === 0 && (
        <div className="empty" role="status">
          <b className="display">Out of ammo</b>
          <span>{hud.weapons.some((w) => w.ammo + w.reserve > 0) ? 'Switch weapon, or find an ammo pack' : `Find an ammo pack (orange on the map). ${TOUCH ? 'Tool' : 'V'} swings your tool.`}</span>
        </div>
      )}
      {hud.emote && !hud.overview && (
        // The key replays the pop-in for each new emote.
        <div key={hud.emote.seq} className="said" style={{ '--flair': FLAIR[hud.emote.id][1] } as CSSProperties}>
          <b className="display">{hud.emote.line}</b>
          {Array.from({ length: 9 }, (_, i) => (
            <i key={i} style={{ left: `${(i * 31) % 100}%`, animationDelay: `${(i % 5) * 0.16}s` }}>
              {FLAIR[hud.emote!.id][0]}
            </i>
          ))}
        </div>
      )}
      {hud.prompt && <div className="prompt">{hud.prompt}</div>}
      {hud.message && <div className="toast">{hud.message}</div>}

      <div className={`vitals ${tone}`} role="status" aria-label={`Health ${hud.health}${hud.shield > 0 ? `, shield ${hud.shield}` : ''}`}>
        {hud.boosts.length > 0 && <p>{hud.boosts.map((b) => `${b.kind} ${b.seconds}s`).join(' · ')}</p>}
        {hud.shield > 0 && (
          <span className="shieldbar" style={{ '--helmet': HELMETS[hud.helmet].color } as CSSProperties}>
            <i style={{ width: `${Math.min(100, (hud.shield / hud.maxShield) * 100)}%` }} />
          </span>
        )}
        <div className="health">
          <span className="lifebar">
            {Array.from({ length: Math.ceil(hud.maxHealth / BLOCK) }, (_, i) => {
              // How much of this block is left.
              const fill = `${Math.max(0, Math.min(1, (hud.health - i * BLOCK) / BLOCK)) * 100}%`;
              return (
                <i key={i}>
                  {/* The white part drains a moment later, showing what was just lost. */}
                  <u style={{ width: fill }} />
                  <s style={{ width: fill }} />
                </i>
              );
            })}
          </span>
          <strong className="display">{hud.health}</strong>
        </div>
      </div>

      <div className="powers">
      <div className={ability.wait > 0 ? 'ability' : 'ability ready'}>
        <span className="dial" style={{ background: `conic-gradient(var(--orange-lit) ${ability.ready * 360}deg, rgb(255 255 255 / 0.14) 0)` }}>
          <b>{ability.wait > 0 ? <span className="display">{ability.wait}</span> : <Icon name={ABILITY_ICON[ability.id]} />}</b>
        </span>
        <strong className="display">{ability.name}</strong>
        <small>{ability.active || (ability.wait > 0 ? 'Recharging' : 'Ready')}</small>
        {decoy > 0 ? <small className="decoy-wait display">Decoy {decoy}s</small> : null}
        <kbd>X</kbd>
      </div>

      </div>

      <div className="arsenal">
        {(
          <div className={grenade.count ? 'grenades' : 'grenades none'}>
            <span>
              <small>Grenades</small>
              <b className="display">{grenade.count ? grenade.name : 'None'}</b>
            </span>
            {Array.from({ length: Math.max(GRENADE_RULES.perLife, grenade.count) }, (_, i) => (
              <i key={i} className={i < grenade.count ? 'full' : ''}>
                <Picture look={{ grenade: grenade.kind }} />
              </i>
            ))}
            <strong className="display">{grenade.count}</strong>
            <kbd>Q</kbd>
          </div>
        )}
        {hud.toolsOnly ? (
          <div className="ammo brawl">
            <span>
              <small>Tool brawl</small>
              <b className="display">Click to swing</b>
            </span>
          </div>
        ) : (
        <div className={hud.reloading || hud.ammo + hud.reserve === 0 || hud.ammo <= hud.magazine * 0.25 ? 'ammo low' : 'ammo'}>
          <small>
            {active.name}
            {hud.evolved && <em className="evolved"> {hud.evolved}</em>}
          </small>
          {hud.reloading ? (
            <b className="display reloading">Reloading…</b>
          ) : hud.ammo + hud.reserve === 0 ? (
            <b className="display reloading">No ammo</b>
          ) : (
            <b className="display" title="Loaded / spare">
              {hud.ammo}
              <span> {hud.reserve}</span>
            </b>
          )}
          <span className="rounds" aria-hidden>
            {Array.from({ length: Math.min(hud.magazine, 40) }, (_, i) => (
              <i key={i} className={i < Math.ceil((hud.ammo / hud.magazine) * Math.min(hud.magazine, 40)) ? 'full' : ''} />
            ))}
          </span>
          <p>
            <kbd>1</kbd>
            <kbd>2</kbd> switch <kbd>R</kbd> reload <kbd>V</kbd> swing
          </p>
        </div>
        )}
      </div>
    </>
  );
}

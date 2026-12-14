import { SEASON, MAPS, LOADOUT_OPTIONS, MODES, WEAPONS, XP_PER_LEVEL, cosmetic, type WeaponId } from '@helmet-wars/shared';
import { useState } from 'react';
import { levelOf, tierOf } from '../../game/core/progress';
import { Icon, type IconName } from '../icons';
import { Bar, Panel, Picture, Title, type MenuProps } from './common';

function ago(at: number): string {
  const minutes = Math.max(0, Math.round((Date.now() - at) / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
}

const ratio = (kills: number, deaths: number) => (kills / Math.max(1, deaths)).toFixed(2);

export function CareerPage({ settings, change, profile, open }: MenuProps) {
  const { level, xp } = levelOf(profile);
  const pass = tierOf(profile);
  const { combat, totals, history } = profile;
  const [editing, setEditing] = useState(false);
  const accuracy = combat.shots ? Math.round((combat.hits / combat.shots) * 100) : 0;
  const stats: [string, IconName, string][] = [
    ['Wins', 'trophy', totals.wins.toLocaleString('en')],
    ['Eliminations', 'skull', totals.eliminations.toLocaleString('en')],
    ['Accuracy', 'target', combat.shots ? `${accuracy}%` : '–'],
    ['K/D', 'career', totals.eliminations || combat.deaths ? ratio(totals.eliminations, combat.deaths) : '–'],
  ];
  const kills = Object.values(combat.weaponKills).reduce((a, b) => a + (b ?? 0), 0);
  const favourites = (LOADOUT_OPTIONS.flat() as WeaponId[])
    .map((id) => [id, combat.weaponKills[id] ?? 0] as const)
    .sort((a, b) => b[1] - a[1])
    .filter(([, count]) => count > 0)
    .slice(0, 3);
  const achievements: [IconName, string, string, number, number][] = [
    ['target', 'Elimination streak', 'Get 10 eliminations in one life', combat.bestStreak, 10],
    ['trophy', 'Win streak', 'Win 5 matches in a row', combat.bestWinStreak, 5],
    ['sparkle', 'Sharp shooter', 'Finish a match at 65% accuracy', combat.bestAccuracy >= 0.65 ? 1 : 0, 1],
    ['crown', 'Veteran', 'Reach level 50', level, 50],
  ];
  const earned = achievements.filter(([, , , value, goal]) => value >= goal).length;

  return (
    <div className="career">
      <Title name="Career" />
      <section className="panel who">
        <Picture look={{ helmet: settings.helmet, paint: cosmetic(settings.skins[settings.helmet] ?? '')?.paint }} />
        <div>
          {editing ? (
            <input
              autoFocus
              maxLength={32}
              defaultValue={settings.name}
              aria-label="Display name"
              onBlur={(e) => {
                change({ name: e.target.value.trim() || 'Player' });
                setEditing(false);
              }}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
          ) : (
            <h2 className="display">{settings.name}</h2>
          )}
          <p className="display">Player level {level}</p>
          <small>
            {xp} / {XP_PER_LEVEL} XP to the next level
          </small>
          <Bar value={xp} max={XP_PER_LEVEL} />
        </div>
        <button className="flat" aria-label="Change name" onClick={() => setEditing(true)}>
          <Icon name="pencil" />
        </button>
      </section>

      <div className="numbers">
        {stats.map(([name, icon, value]) => (
          <section key={name} className="panel">
            <span>
              <Icon name={icon} /> {name}
            </span>
            <strong className="display">{value}</strong>
          </section>
        ))}
      </div>

      {kills > 0 && (
        <Panel title="Favorite guns" className="favourites">
          {favourites.map(([id, count]) => (
            <div key={id}>
              <Picture look={{ weapon: id }} />
              <span>
                <b className="display">{WEAPONS[id].name}</b>
                <small>{`${Math.round((count / kills) * 100)}% of eliminations`}</small>
              </span>
            </div>
          ))}
        </Panel>
      )}

      <Panel title="Match history" className="history">
        {history.length === 0 && <p className="note">Finish a match and it will appear here.</p>}
        {history.slice(0, 4).map((match) => (
          <div key={match.at}>
            <img src={`${import.meta.env.BASE_URL}ui/${match.map ?? 'scrapyard'}.jpg`} alt="" />
            <span>
              <b className="display">{MODES[match.mode]?.name ?? 'Match'}</b>
              <small>{(MAPS[match.map ?? 'scrapyard'] ?? MAPS.scrapyard).name} · bots</small>
            </span>
            <em className={match.won ? 'display win' : 'display loss'}>{match.won ? 'Victory' : 'Defeat'}</em>
            <span>
              <b>
                {match.kills} K / {match.deaths} D
              </b>
              <small>{ratio(match.kills, match.deaths)} K/D</small>
            </span>
            <small>{ago(match.at)}</small>
          </div>
        ))}
      </Panel>

      <Panel title="Progression" className="progression" action={<em>Season {SEASON.number}</em>}>
        <button onClick={() => open('pass')}>
          <Icon name="crown" />
          <span>
            <b className="display">Battle pass · tier {pass.level}</b>
            <Bar value={pass.xp} max={XP_PER_LEVEL} />
          </span>
          <Icon name="next" />
        </button>
      </Panel>

      <Panel title="Achievements" className="achievements" action={<em>{earned} / {achievements.length}</em>}>
        {achievements.map(([icon, name, note, value, goal]) => (
          <div key={name}>
            <i>
              <Icon name={icon} />
            </i>
            <span>
              <b className="display">{name}</b>
              <small>{note}</small>
              <Bar value={value} max={goal} />
            </span>
            <em>{value >= goal ? <Icon name="check" /> : `${value} / ${goal}`}</em>
          </div>
        ))}
      </Panel>
    </div>
  );
}

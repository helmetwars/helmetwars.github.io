import { DIFFICULTIES, HEALTH_MODES, MAPS, MAP_IDS, MODES, type DifficultyId, type HealthMode, type HelmetId, type ModeId } from '@helmet-wars/shared';
import { Icon } from '../icons';
import { BotChoice, Dropdown, MAP_NOTES } from './choices';
import { BLOCKED, Picture, TeamChoice, type MenuProps } from './common';

/** Bot names and helmets as the match will assign them. */
const ROSTER: [string, HelmetId][] = [
  ['Rivet', 'volt'], ['Bolt', 'jet'], ['Sprocket', 'phantom'], ['Crank', 'titan'], ['Torque', 'knight'], ['Gasket', 'astro'], ['Piston', 'viking'],
];

export function RoomPage({ settings, change, open, loading, blocked, play }: MenuProps) {
  // A room needs a concrete mode.
  const mode: ModeId = settings.mode === 'custom' ? 'ffa' : settings.mode;
  const teamMode = MODES[mode].teams;
  const me: [string, HelmetId] = [settings.name, settings.helmet];
  const team = (title: string, tone: string, members: [string, HelmetId, boolean][]) => (
    <section className={`team ${tone}`}>
      <header className="display">
        {title}
        <span>{members.length}</span>
      </header>
      <ul>
        {members.map(([name, helmet, you], i) => (
          <li key={name + i}>
            {you ? <Icon name="crown" /> : <span />}
            <Picture look={{ helmet }} />
            <b className="display">{name}</b>
            <small>{you ? '(You)' : 'Bot'}</small>
          </li>
        ))}
      </ul>
    </section>
  );

  const bots = ROSTER.slice(0, Math.max(teamMode ? 1 : 0, settings.bots)).map(([name, helmet]) => [name, helmet, false] as [string, HelmetId, boolean]);
  const mine: [string, HelmetId, boolean] = [...me, true];
  let teams;
  if (teamMode) {
    // The game deals the sides; if you picked one, you are shown on it.
    const side = settings.team === 'red' ? 1 : 0;
    const sides: [string, HelmetId, boolean][][] = [[], []];
    sides[side]!.push(mine);
    for (const bot of bots) sides[sides[side]!.length > sides[1 - side]!.length ? 1 - side : sides[0]!.length <= sides[1]!.length ? 0 : 1]!.push(bot);
    teams = (
      <>
        {team('Blue team', 'b', sides[0]!)}
        <b className="versus display">VS</b>
        {team('Red team', 'a red', sides[1]!)}
      </>
    );
  } else {
    teams = team('Players', 'a', [mine, ...bots]);
  }

  return (
    <div className="room-page">
      <header>
        <button className="back" aria-label="Back to Play" onClick={() => open('play')}>
          <Icon name="back" />
        </button>
        <h1 className="display">Custom room</h1>
        <span className="code">Against bots</span>
      </header>
      <div className={teamMode ? 'teams' : 'teams one'}>{teams}</div>
      <div className="room-setup">
        <figure>
          <img src={`${import.meta.env.BASE_URL}ui/${settings.map}.jpg`} alt="" />
          <figcaption className="display">
            <Icon name="pin" /> {MAPS[settings.map].name}
          </figcaption>
        </figure>
        <div className="panel options">
          <Dropdown label="Mode" value={mode} options={(['heist', 'ffa', 'teams', 'hill', 'capture', 'boss', 'snipers', 'tools'] as const).map((id) => ({ id: id as ModeId, name: MODES[id].name, note: MODES[id].note }))} pick={(mode) => change({ mode })} />
          {MAP_IDS.length > 1 && <Dropdown label="Map" value={settings.map} options={MAP_IDS.map((id) => ({ id, name: MAPS[id].name, note: MAP_NOTES[id] }))} pick={(map) => change({ map })} />}
          <BotChoice count={bots.length} least={teamMode ? 1 : 0} most={7} pick={(bots) => change({ bots })} />
          <Dropdown label="Bot difficulty" value={settings.difficulty} off={bots.length === 0} options={(Object.keys(DIFFICULTIES) as DifficultyId[]).map((id) => ({ id, name: DIFFICULTIES[id].name }))} pick={(difficulty) => change({ difficulty })} />
          <Dropdown label="Health" value={settings.health} options={(Object.keys(HEALTH_MODES) as HealthMode[]).map((id) => ({ id, name: HEALTH_MODES[id].name }))} pick={(health) => change({ health })} />
        </div>
        <button
          className="primary start display"
          disabled={loading || blocked}
          onClick={() => {
            change({ mode });
            play(true);
          }}
        >
          <Icon name="play" /> {blocked ? BLOCKED : loading ? 'Loading…' : 'Start match'}
        </button>
      </div>
      <div className="room-share">
        {teamMode && <TeamChoice settings={settings} change={change} />}
        <button className="flat" onClick={() => open('online')}>
          <Icon name="people" /> Play with friends instead
        </button>
      </div>
    </div>
  );
}

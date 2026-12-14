import { DIFFICULTIES, HEALTH_MODES, MAPS, MAP_IDS, MAX_TEAMS, MODES, NET, type DifficultyId, type HealthMode, type HelmetId, type RoomSettings } from '@helmet-wars/shared';
import { Fragment, useState } from 'react';
import { Icon } from '../icons';
import { inviteLink } from '../Invite';
import { publicServer } from '../../game/networking/session';
import { sideColor, sideName } from '../../game/core/teams';
import { BotChoice, Dropdown, MAP_NOTES } from './choices';
import { BLOCKED, Picture, type MenuProps } from './common';

/** Play with friends: make or join a room, then the host starts the match. */
export function OnlinePage({ online, open, loading, blocked }: MenuProps) {
  const { state, session, code, setCode } = online;
  const [copied, setCopied] = useState('');
  const { room } = state;

  const header = (title: string, extra?: React.ReactNode) => (
    <header>
      <button className="back" aria-label="Back to Play" onClick={() => open('play')}>
        <Icon name="back" />
      </button>
      <h1 className="display">{title}</h1>
      {extra}
    </header>
  );

  if (!room) {
    const busy = state.status === 'connecting' || loading;
    return (
      <div className="room-page online-page">
        {header('Play with friends')}
        <div className="doors">
          <section className="panel">
            <Icon name="plus" />
            <h2 className="display">Create a room</h2>
            <p>You get a code to send to your friends. You choose the mode and start the match.</p>
            <button className="primary display" disabled={busy || blocked} onClick={() => session.create(online.you())}>
              {blocked ? BLOCKED : 'Create room'}
            </button>
          </section>
          <form
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              if (!blocked) session.join(code, online.you());
            }}
          >
            <Icon name="link" />
            <h2 className="display">Join a room</h2>
            <p>Type the code a friend sent you.</p>
            <input className="display" value={code} maxLength={NET.codeLength} placeholder="CODE" aria-label="Room code" autoCapitalize="characters" onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
            <button className="primary display" disabled={busy || blocked || code.length !== NET.codeLength}>
              {blocked ? BLOCKED : 'Join room'}
            </button>
          </form>
        </div>
        <p className={state.error ? 'status bad' : 'status'} role="status">
          {state.status === 'connecting' ? (publicServer() ? 'Connecting… a sleeping server can take a minute to wake.' : 'Connecting…') : state.error}
        </p>
      </div>
    );
  }

  const host = room.hostId === state.you;
  const s = room.settings;
  const teamMode = MODES[s.mode].teams;
  const set = (patch: Partial<RoomSettings>) => session.settings({ ...s, ...patch });
  const people = room.members.map((m) => ({ id: m.id, name: m.name, helmet: m.helmet as HelmetId, bot: false, team: m.team }));
  const most = NET.maxPlayers - people.length;
  const count = Math.min(Math.max(teamMode && people.length < 2 ? 1 : 0, s.bots), most);
  const bots = Array.from({ length: count }, (_, i) => ({ id: `bot-${i}`, name: 'Bot', helmet: (['volt', 'jet', 'phantom', 'titan', 'knight', 'astro', 'viking'] as const)[i % 7]!, bot: true, team: null as number | null }));
  // Sides in a team mode, 2 to MAX_TEAMS. The server deals them the same way: wishes first while there is room, then the smallest side.
  const sides = teamMode ? Math.min(MAX_TEAMS, Math.max(2, s.teams ?? 2)) : 2;
  const teams: (typeof people)[] = Array.from({ length: sides }, () => []);
  if (teamMode) {
    const cap = Math.ceil((people.length + bots.length) / sides);
    const wish = (team: number | null) => team !== null && Number.isInteger(team) && team >= 0 && team < sides;
    const order = [...people].sort((x, y) => Number(wish(y.team)) - Number(wish(x.team))).concat(bots);
    for (const p of order) {
      const sizes = teams.map((t) => t.length);
      const smallest = sizes.indexOf(Math.min(...sizes));
      teams[wish(p.team) && teams[p.team!]!.length < cap ? p.team! : smallest]!.push(p);
    }
  } else {
    teams[0] = [...people, ...bots];
    teams.length = 1;
  }
  const mySide = Math.max(0, teams.findIndex((t) => t.some((p) => p.id === state.you)));
  const nextSide = (mySide + 1) % sides;
  const copy = (what: string, text: string) =>
    navigator.clipboard?.writeText(text).then(
      () => setCopied(what),
      () => setCopied(''),
    );
  const invite = inviteLink(room.code);
  const column = (title: string, tone: string, list: typeof people, colour?: string) => (
    <section className={`team ${tone}`}>
      <header className="display" style={colour ? { color: colour } : undefined}>
        {title}
        <span>{list.length}</span>
      </header>
      <ul>
        {list.map((p) => (
          <li key={p.id}>
            {p.id === room.hostId ? <Icon name="crown" /> : <span />}
            <Picture look={{ helmet: p.helmet }} />
            <b className="display">{p.name}</b>
            <small>{p.id === state.you ? '(You)' : p.bot ? 'Bot' : 'Friend'}</small>
          </li>
        ))}
      </ul>
    </section>
  );
  return (
    <div className="room-page online-page">
      {header(
        'Your room',
        <span className="code">
          Room code: <b>{room.code}</b>
          <button className="flat" onClick={() => copy('code', room.code)}>
            {copied === 'code' ? 'Copied' : 'Copy'}
          </button>
        </span>,
      )}
      <div className="teams" style={{ gridTemplateColumns: Array.from({ length: 2 * teams.length - 1 }, (_, i) => (i % 2 ? (teams.length === 2 ? '90px' : '40px') : 'minmax(0, 1fr)')).join(' ') }}>
        {teams.map((list, side) =>
          teamMode ? (
            <Fragment key={side}>
              {side > 0 && <b className="versus display">{sides === 2 ? 'VS' : '·'}</b>}
              {column(`${sideName(side).replace(/^./, (c) => c.toUpperCase())} team`, side === 0 ? 'b' : side === 1 ? 'a red' : 'a', list, side < 2 ? undefined : sideColor(side))}
            </Fragment>
          ) : (
            <Fragment key={side}>{column('Players', 'a', list)}</Fragment>
          ),
        )}
      </div>
      <div className="room-setup">
        <figure>
          <img src={`${import.meta.env.BASE_URL}ui/${s.map}.jpg`} alt="" />
          <figcaption className="display">
            <Icon name="pin" /> {MAPS[s.map].name}
          </figcaption>
        </figure>
        <div className="panel options">
          <Dropdown label="Mode" value={s.mode} off={!host} options={(['heist', 'ffa', 'teams', 'hill', 'capture', 'boss', 'snipers', 'tools'] as const).map((id) => ({ id, name: MODES[id].name, note: MODES[id].note }))} pick={(mode) => set({ mode })} />
          {teamMode && (
            <Dropdown label="Teams" value={String(sides)} off={!host} options={Array.from({ length: MAX_TEAMS - 1 }, (_, i) => String(i + 2)).map((n) => ({ id: n, name: `${n} teams` }))} pick={(n) => set({ teams: Number(n) })} />
          )}
          {MAP_IDS.length > 1 && <Dropdown label="Map" value={s.map} off={!host} options={MAP_IDS.map((id) => ({ id, name: MAPS[id].name, note: MAP_NOTES[id] }))} pick={(map) => set({ map })} />}
          <BotChoice count={count} least={teamMode && people.length < 2 ? 1 : 0} most={most} off={!host} pick={(bots) => set({ bots })} />
          <Dropdown label="Bot difficulty" value={s.difficulty} off={!host || count === 0} options={(Object.keys(DIFFICULTIES) as DifficultyId[]).map((id) => ({ id, name: DIFFICULTIES[id].name }))} pick={(difficulty) => set({ difficulty })} />
          <Dropdown label="Health" value={s.health} off={!host} options={(Object.keys(HEALTH_MODES) as HealthMode[]).map((id) => ({ id, name: HEALTH_MODES[id].name }))} pick={(health) => set({ health })} />
        </div>
        <button className="primary start display" disabled={!host || loading || blocked || room.playing} onClick={() => session.start()}>
          <Icon name="play" /> {blocked ? BLOCKED : !host ? 'Waiting for the host' : room.playing ? 'Match in progress' : loading ? 'Loading…' : 'Start match'}
        </button>
      </div>
      <div className="room-share">
        {teamMode && (
          <button className="flat" onClick={() => session.team(nextSide)}>
            <Icon name="swords" /> Switch to {sideName(nextSide)} team
          </button>
        )}
        <button className="flat" onClick={() => copy('link', invite)}>
          <Icon name="link" /> {copied === 'link' ? 'Invite link copied' : 'Copy invite link'}
        </button>
        <button className="flat" onClick={() => session.leave()}>
          <Icon name="back" /> Leave room
        </button>
      </div>
      <p className={state.error ? 'status bad' : 'status'} role="status">
        {state.error}
      </p>
    </div>
  );
}

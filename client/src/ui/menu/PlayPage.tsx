import { useState } from 'react';
import { MODES, NET, type ModeId } from '@helmet-wars/shared';
import { Icon, type IconName } from '../icons';
import { MapCards } from './choices';
import { QuickMaps } from './QuickMaps';
import { BLOCKED, TeamChoice, Title, type MenuProps } from './common';

const LIST: [ModeId, IconName][] = [['ffa', 'crown'], ['teams', 'people'], ['hill', 'pin'], ['capture', 'flag'], ['boss', 'crown'], ['snipers', 'target'], ['tools', 'pickaxe'], ['custom', 'settings']];

export function PlayPage({ settings, change, open, loading, blocked, play, online }: MenuProps) {
  /** Quick play is asking which map. */
  const [choosing, setChoosing] = useState(false);
  return (
    <>
      <Title name="Play" note="Jump into a match, or set up your own." />
      <div className="rail modes-rail">
        {LIST.map(([id, icon]) => (
          <button
            key={id}
            className="display"
            aria-selected={settings.mode === id}
            onClick={() => {
              change({ mode: id });
              if (id === 'custom') open('room');
            }}
          >
            <Icon name={icon} />
            <span>
              {MODES[id].name}
              <small>{MODES[id].note}</small>
            </span>
            <Icon name="next" />
          </button>
        ))}
      </div>

      <MapCards value={settings.map} pick={(map) => change({ map })} />

      <div className="rooms">
        <button className="panel room-button display" onClick={() => open('online')}>
          <Icon name="people" /> Play with friends
        </button>
        <form
          className="panel join"
          onSubmit={(e) => {
            e.preventDefault();
            if (!blocked && online.code.length === NET.codeLength) online.session.join(online.code, online.you());
            open('online');
          }}
        >
          <b className="display">
            <Icon name="link" /> Join room
          </b>
          <div>
            <input value={online.code} maxLength={NET.codeLength} placeholder="Enter room code" aria-label="Room code" onChange={(e) => online.setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
            <button aria-label="Join" title={blocked ? BLOCKED : undefined} disabled={blocked || online.code.length !== NET.codeLength}>
              <Icon name="next" />
            </button>
          </div>
        </form>
        <button className="panel room-button display" onClick={() => open('room')}>
          <Icon name="settings" /> Custom vs bots
        </button>
      </div>

      {MODES[settings.mode].teams && <TeamChoice settings={settings} change={change} />}

      {choosing && (
        <QuickMaps
          last={settings.map}
          difficulty={settings.difficulty}
          setDifficulty={(difficulty) => change({ difficulty })}
          close={() => setChoosing(false)}
          pick={(map) => {
            change({ map });
            play(true);
          }}
        />
      )}

      <button className="primary quick-play display" disabled={loading || blocked} onClick={() => (settings.mode === 'custom' ? open('room') : setChoosing(true))}>
        <Icon name="play" /> {blocked ? BLOCKED : 'Quick play'}
      </button>
      <p className="quick-note">
        Quick play is against bots.{' '}
        <button className="link" disabled={loading || blocked} title={blocked ? BLOCKED : loading ? 'Still loading' : undefined} onClick={() => play(false)}>
          Practice alone
        </button>{' '}
        ·{' '}
        <button className="link" disabled={loading || blocked} title={blocked ? BLOCKED : loading ? 'Still loading' : undefined} onClick={() => play(false, true)}>
          Tutorial
        </button>
      </p>
    </>
  );
}

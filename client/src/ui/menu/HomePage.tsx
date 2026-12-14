import { ABILITIES, SEASON, COSMETICS, HELMETS, QUESTS, questClaimed, type HelmetId, type ModeId } from '@helmet-wars/shared';
import { useEffect, useState } from 'react';
import { claimDaily } from '../../game/core/progress';
import { recommend } from '../../game/core/recommend';
import { Icon } from '../icons';
import { QuickMaps } from './QuickMaps';
import { BLOCKED, Bar, Currency, Panel, Picture, type MenuProps } from './common';

function untilMidnight(): string {
  const now = new Date();
  const minutes = Math.ceil((new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime()) / 60000);
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** Items for sale that you lack, in an order that changes each day. */
export function featured(owned: (id: string) => boolean, count: number) {
  const day = Math.floor(Date.now() / 86400000);
  const order = (id: string) => {
    let hash = day;
    for (const letter of id) hash = (hash * 31 + letter.charCodeAt(0)) % 9973;
    return hash;
  };
  return COSMETICS.filter((c) => c.price && !owned(c.id))
    .sort((a, b) => order(a.id) - order(b.id))
    .slice(0, count);
}

const Heads = ({ ids }: { ids: [HelmetId, number][] }) => (
  <>
    {ids.map(([id, turn], i) => (
      <Picture key={i} look={{ helmet: id, turn }} />
    ))}
  </>
);

export function HomePage({ settings, change, profile, refresh, open, loading, blocked, play, online }: MenuProps) {
  const [left, setLeft] = useState(untilMidnight);
  useEffect(() => {
    const timer = setInterval(() => setLeft(untilMidnight()), 30000);
    return () => clearInterval(timer);
  }, []);
  /** Quick play is asking which map. */
  const [choosing, setChoosing] = useState(false);
  const { wallet } = profile;
  const start = (mode: ModeId) => {
    change({ mode });
    play(true);
  };
  /** Online games with other people in them, shown as a note under the button. */
  const [joinNote, setJoinNote] = useState('');
  /** How many people are online now, and some of their names. */
  const [presence, setPresence] = useState<{ online: number; names: string[] } | null>(null);
  useEffect(() => {
    let live = true;
    const look = () => void online.session.openRooms().then((r) => live && r && setPresence({ online: r.online, names: r.names }));
    look();
    const timer = setInterval(look, 30000);
    return () => {
      live = false;
      clearInterval(timer);
    };
    // The session is fixed for the life of the menu.
  }, []);
  const joinGame = async () => {
    setJoinNote('Looking for a game…');
    const list = await online.session.openRooms();
    if (list === null) return setJoinNote('No online server answered. Try again in a minute.');
    // Only games with more than one person in them.
    const busy = list.rooms.find((r) => r.people > 1);
    if (!busy) return setJoinNote('No game has more than one person right now. Create one with Custom Battle.');
    setJoinNote('');
    online.session.join(busy.code, online.you());
    open('online');
  };

  return (
    <>

      <div className="welcome">
        <em className="display season-tag">
          <Icon name="crown" /> Season {SEASON.number}
        </em>
        <p className="display over">Welcome to</p>
        <h2 className="display">
          Helmet <span>Wars</span>
        </h2>
        <p className="display under">
          Fast-paced browser shooter
          <br />
          with helmet characters.
        </p>
      </div>

      {choosing && (
        <QuickMaps
          last={settings.map}
          difficulty={settings.difficulty}
          setDifficulty={(difficulty) => change({ difficulty })}
          close={() => setChoosing(false)}
          pick={(map) => {
            change({ map });
            start('heist');
          }}
        />
      )}

      <button className="quick display" disabled={loading || blocked} onClick={() => setChoosing(true)}>
        <i className="badge">
          <Icon name="play" />
        </i>
        <span>
          {loading ? 'Loading…' : blocked ? BLOCKED : 'Quick play'}
          <small>Helmet Heist against bots</small>
        </span>
        <i className="arrows" aria-hidden>
          ›››
        </i>
      </button>

      <button className="join-game display" disabled={loading || blocked} onClick={joinGame}>
        <Icon name="link" /> {blocked ? BLOCKED : 'Public play'}
      </button>
      {presence && (
        <p className="online-now" role="status">
          <b>{presence.online}</b> online{presence.names.length ? `: ${presence.names.join(', ')}` : ''}
        </p>
      )}
      {joinNote && <p className="status" role="status">{joinNote}</p>}

      <div className="modes">
        <button className="mode team" disabled={loading || blocked} title={blocked ? BLOCKED : loading ? 'Still loading' : undefined} onClick={() => start('teams')}>
          <b className="display">Team</b>
          <span className="display">Battle</span>
          <div>
            <Heads ids={[['volt', 0.55], ['volt', 0.4], ['samurai', -0.4], ['samurai', -0.55]]} />
          </div>
          <em className="display">{blocked ? BLOCKED : loading ? 'Loading…' : 'Play'}</em>
        </button>
        <button className="mode duel" disabled={loading || blocked} title={blocked ? BLOCKED : loading ? 'Still loading' : undefined} onClick={() => start('hill')}>
          <b className="display">King of</b>
          <span className="display">the Hill</span>
          <div>
            <Icon name="crown" />
            <Picture look={{ helmet: 'knight', turn: -0.35 }} />
          </div>
          <em className="display">{blocked ? BLOCKED : loading ? 'Loading…' : 'Play'}</em>
        </button>
        <button className="mode custom" onClick={() => open('room')}>
          <b className="display">Custom</b>
          <span className="display">Battle</span>
          <div>
            <Icon name="wrench" />
          </div>
          <em className="display">Set up</em>
        </button>
      </div>

      {/* Who you are playing as, under the floating helmet. */}
      <button className="nameplate" onClick={() => open('locker')} title="Change helmet">
        <b className="display">{HELMETS[settings.helmet].name}</b>
        <span>
          <Icon name="bolt" /> {ABILITIES[settings.ability || HELMETS[settings.helmet].ability].name}
        </span>
      </button>

      <div className="side">
        <Panel icon="bolt" title="Recommended" className="tips">
          {recommend(profile, 0).map((tip) => (
            <button key={tip.text} className="tip" onClick={() => open(tip.target)}>
              {tip.text}
            </button>
          ))}
        </Panel>

        <Panel icon="people" title="Play with friends" className="party">
          <p className="friend-note">Create a room and share its code, or type a friend's room code to join.</p>
          <button className="join-friend display" onClick={() => open('online')}>
            <Icon name="plus" /> Create room
          </button>
          <button className="join-friend display" onClick={() => open('online')}>
            <Icon name="link" /> Join room
          </button>
        </Panel>

        <Panel icon="calendar" title="Daily quests" className="quests" action={<em><Icon name="clock" /> {left}</em>}>
          {QUESTS.map((quest) => {
            const value = Math.min(profile.daily[quest.id], quest.goal);
            const taken = questClaimed(wallet, quest.id, profile.day);
            const ready = value >= quest.goal && !taken;
            return (
              <div key={quest.id} className={ready ? 'quest ready' : taken ? 'quest taken' : 'quest'}>
                <span>{quest.name}</span>
                <Bar value={value} max={quest.goal} />
                <small>
                  {value} / {quest.goal}
                </small>
                {ready ? (
                  <button
                    className="claim"
                    onClick={() => {
                      claimDaily(quest.id);
                      refresh();
                    }}
                  >
                    Claim
                  </button>
                ) : (
                  <b>
                    {taken ? (
                      <Icon name="check" />
                    ) : (
                      (quest.reward.kind === 'coins' || quest.reward.kind === 'gems') && (
                        <>
                          <Currency kind={quest.reward.kind} /> {quest.reward.amount}
                        </>
                      )
                    )}
                  </b>
                )}
              </div>
            );
          })}
        </Panel>
      </div>

      <div className="shelf">
      </div>
    </>
  );
}

import { lockKeysInFullscreen, lockMouse } from '../game/core/mouse';
import { rumble } from '../game/movement/gamepad';
import { hudScale } from '../game/player/portrait';
import { MAPS, cosmetic, owns, type Activity, type NetProfile } from '@helmet-wars/shared';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { sound } from '../game/audio/sound';
import { KillBanner } from '../ui/KillBanner';
import { Game, type Kill, type Downed, type HudState, type MatchResult, type ShotFeedback } from '../game/core/Game';
import { preloadFiles, preloadRest } from '../game/core/preload';
import { loadProfile, recordActivity, recordResult } from '../game/core/progress';
import { hasName, markNamed } from '../game/core/reset';
import { submitResult } from '../game/core/leaderboard';
import { splashDone, splashProgress } from '../game/core/splash';
import { TOUCH, goLandscape } from '../game/core/touch';
import { RemoteMatch } from '../game/networking/remoteMatch';
import { Session } from '../game/networking/session';
import { loadSettings, saveSettings, type Settings } from '../game/core/settings';
import type { HeroPlace } from '../game/player/menuHero';
import { Hud } from '../ui/Hud';
import type { Preview, Tab } from '../ui/menu/common';
import { Menu } from '../ui/menu/Menu';
import { NameFirst } from '../ui/NameFirst';
import { WhatsNew } from '../ui/WhatsNew';
import { Pause } from '../ui/Pause';
import { Redeploy } from '../ui/Redeploy';
import { Results } from '../ui/Results';
import { Fps, Ping } from '../ui/Fps';
import { Stage } from '../ui/Stage';
import { TouchControls } from '../ui/TouchControls';
import { NoGraphics } from '../ui/NoGraphics';

type Phase = 'loading' | 'menu' | 'playing' | 'paused' | 'down' | 'results';

/** Settings with anything you do not own taken off. */
function ownedOnly(settings: Settings): Settings {
  const { wallet } = loadProfile();
  const has = (id: string) => !!cosmetic(id) && owns(wallet, id);
  return {
    ...settings,
    helmet: has(`helmet:${settings.helmet}`) ? settings.helmet : 'striker',
    skins: Object.fromEntries(Object.entries(settings.skins).filter(([, id]) => id && has(id))),
    wrap: has(settings.wrap) ? settings.wrap : '',
    weaponSkins: Object.fromEntries(Object.entries(settings.weaponSkins).filter(([, id]) => id && has(id))),
    emote: has(settings.emote) ? settings.emote : 'emote:nod',
    tool: has(settings.tool) ? settings.tool : 'tool:wrench',
    tracer: has(settings.tracer) ? settings.tracer : 'tracer:default',
    finisher: has(settings.finisher) ? settings.finisher : 'finisher:default',
  };
}

/** How others see you online. */
function netProfile(): NetProfile {
  const s = ownedOnly(loadSettings());
  return { name: s.name, helmet: s.helmet, ability: s.ability, skin: s.skins[s.helmet] ?? '', wrap: s.wrap, tool: s.tool, tracer: s.tracer, finisher: s.finisher, loadout: s.loadout };
}

/** A room code in the address, from an invite link. */
const invited = () => (new URLSearchParams(window.location.search).get('room') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [tab, setTab] = useState<Tab>(() => (invited() ? 'online' : 'home'));
  const session = useRef<Session>(null!);
  session.current ??= new Session();
  const [net, setNet] = useState(session.current.state);
  const [code, setCode] = useState(invited);
  /** The current match is running on the server. */
  const [remote, setRemote] = useState(false);
  const [hud, setHud] = useState<HudState | null>(null);
  const [settings, setSettings] = useState(() => ownedOnly(loadSettings()));
  const [profile, setProfile] = useState(loadProfile);
  const [problem, setProblem] = useState('');
  /** 3D could not start: the menus work, the play buttons do not. */
  const [no3d, setNo3d] = useState(false);
  const [no3dCard, setNo3dCard] = useState(false);
  /** A new player in this browser has not chosen a name yet. */
  const [named, setNamed] = useState(hasName);
  const [hit, setHit] = useState<(ShotFeedback & { id: number }) | null>(null);
  /** The newest hits on you, at most three, each fading on its own. */
  const [hurts, setHurts] = useState<{ id: number; angle: number | null; strength: number }[]>([]);
  const [down, setDown] = useState<Downed | null>(null);
  /** The menu opened over the respawn screen. */
  const [overDown, setOverDown] = useState(false);
  const [kill, setKill] = useState<(Kill & { id: number }) | null>(null);
  const [result, setResult] = useState<MatchResult | null>(null);
  /** Whether the current session is a match rather than practice. */
  const inMatch = useRef(true);

  // Ask before closing the tab, only in the middle of a match.
  useEffect(() => {
    if (!inMatch.current || !['playing', 'paused', 'down'].includes(phase)) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [phase]);

  // The HUD follows your size setting and the height of the screen.
  useEffect(() => {
    const fit = () => {
      hudScale.value = TOUCH ? 1 : settings.hudScale * Math.min(1.25, Math.max(0.85, window.innerHeight / 900));
      document.documentElement.style.setProperty('--hud', String(hudScale.value));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [settings.hudScale]);

  const pause = useCallback(() => {
    const g = game.current;
    if (!g?.input.enabled) return;
    // Pausing never costs you a life: in a match the world keeps going online and stands still offline.
    g.input.enabled = false;
    g.input.reset();
    g.paused = true;
    setPhase('paused');
  }, []);

  useEffect(() => {
    const block = (what: string, error: unknown) => {
      // The raw error is for developers only.
      console.error(what, error);
      setNo3d(true);
      setNo3dCard(true);
      setPhase('menu');
      splashDone();
    };
    let instance: Game;
    try {
      instance = new Game(canvas.current!, ownedOnly(loadSettings()));
    } catch (error) {
      block('Could not start 3D graphics', error);
      return;
    }
    game.current = instance;
    const free = () => document.pointerLockElement && document.exitPointerLock();
    instance.onHud = setHud;
    let hits = 0;
    // Quick hits add up into one rising number.
    let stack = { at: 0, damage: 0, crit: false };
    instance.onHit = (shot) => {
      // An elimination has its own sound.
      if (!shot.destroyed) {
        sound.hit();
        rumble('hit');
      }
      const now = performance.now();
      const fresh = now - stack.at > 600;
      stack = { at: shot.destroyed ? 0 : now, damage: (fresh ? 0 : stack.damage) + shot.damage, crit: (!fresh && stack.crit) || !!shot.crit };
      setHit({ ...shot, damage: Math.round(stack.damage), crit: stack.crit, id: ++hits });
    };
    instance.onHurt = (angle, amount) => setHurts((now) => [...now.slice(-2), { angle, strength: Math.min(1, Math.max(0.3, amount / 45)), id: ++hits }]);
    instance.onKill = (made) => setKill({ ...made, id: ++hits });
    instance.onActivity = (activity: Activity) => setProfile(recordActivity(activity));
    instance.onDown = (by) => {
      setDown(by);
      setPhase('down');
      // Free the mouse for the respawn screen. Input is already off, so this does not pause.
      free();
    };
    instance.onResult = (finished) => {
      setProfile(recordResult(finished));
      if (!finished.finished) return;
      // A bot or offline match counts on the leaderboard too, under the name you chose.
      void submitResult({ name: loadSettings().name, won: finished.won, kills: finished.kills, deaths: finished.deaths, seconds: finished.seconds });
      instance.input.enabled = false;
      instance.input.reset();
      setResult(finished);
      sound.result(finished.won);
      setPhase('results');
      free();
    };
    instance.onView = (view) => {
      const next = { ...loadSettings(), view };
      saveSettings(next);
      setSettings(next);
    };
    instance.onToggleDusk = () => {
      const next = loadSettings();
      next.dusk = !next.dusk;
      saveSettings(next);
      setSettings(next);
      instance.applySettings(next);
    };
    // Everything is fetched and built behind the loading screen, so the menu opens ready to play.
    const load = async () => {
      await preloadFiles(loadSettings().helmet, (share) => splashProgress(share * 0.85, 'Downloading'));
      if (game.current !== instance) return [];
      splashProgress(0.9, 'Building the yard');
      // Only the chosen map now; another is built when you pick it.
      return instance.start();
    };
    load().then(
      (missing) => {
        if (game.current !== instance) return;
        if (import.meta.env.DEV && missing.length) setProblem(`${missing.length} models not built yet: showing block placeholders.`);
        setPhase('menu');
        setHud(instance.hud());
        splashProgress(1, 'Ready');
        splashDone();
        void preloadRest(loadSettings().helmet);
      },
      (error) => {
        if (game.current === instance) block('Could not load the game', error);
      },
    );
    // Losing pointer lock (Escape) pauses the game.
    const lockChanged = () => !document.pointerLockElement && pause();
    // With the keyboard locked in fullscreen, Escape reaches the page and the mouse has to be freed here.
    const escape = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      pause();
      free();
    };
    instance.onPadPause = () => {
      pause();
      free();
    };
    const unlockKeys = lockKeysInFullscreen();
    document.addEventListener('pointerlockchange', lockChanged);
    // Leaving the page on a phone is its way of pausing.
    const hidden = () => TOUCH && document.hidden && pause();
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerlockchange', lockChanged);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('keydown', escape);
      unlockKeys();
      instance.dispose();
      game.current = null;
    };
  }, [pause]);

  // Others see changes you make to your look while waiting in a room.
  useEffect(() => {
    if (session.current.state.status === 'lobby') session.current.profile(netProfile());
  }, [settings.name, settings.helmet, settings.ability, settings.skins, settings.wrap, settings.tool, settings.tracer, settings.finisher, settings.loadout]);

  // Get the room's map ready while waiting, so the match starts at once.
  const roomMap = net.room?.settings.map;
  useEffect(() => {
    if (roomMap) game.current?.preload(roomMap);
  }, [roomMap]);

  // A soft click for every button.
  useEffect(() => {
    const click = (e: MouseEvent) => (e.target as Element).closest?.('button, select, input[type=checkbox]') && sound.click();
    window.addEventListener('click', click, true);
    return () => window.removeEventListener('click', click, true);
  }, []);

  const home = phase === 'menu' || phase === 'loading';
  useEffect(() => {
    game.current?.showMenu(home);
    // The home screen is quiet, and so is a tab you are not looking at.
    const quiet = () => sound.mute(home || document.hidden);
    quiet();
    document.addEventListener('visibilitychange', quiet);
    return () => document.removeEventListener('visibilitychange', quiet);
  }, [home]);
  useEffect(() => {
    document.documentElement.classList.toggle('calm', settings.reduceMotion);
  }, [settings.reduceMotion]);

  const resume = useCallback(() => {
    const g = game.current;
    if (!g) return;
    (document.activeElement as HTMLElement | null)?.blur();
    g.paused = false;
    g.input.enabled = true;
    // Weapons picked on the pause screen take effect now (online: at your next deploy).
    g.applyLoadout();
    setPhase('playing');
    // On a phone there is no mouse to capture; go full screen and sideways instead.
    if (TOUCH) goLandscape();
    // Refusal is fine: drag-to-look still works.
    else lockMouse(canvas.current!);
  }, []);

  useEffect(() => {
    const link = session.current;
    link.onChange = setNet;
    link.onStart = async (start) => {
      const g = game.current;
      const giveUp = (reason: string) => {
        link.leave();
        setRemote(false);
        setTab('online');
        setProblem(reason);
      };
      if (!g) return giveUp('Left the room: 3D graphics are not available in this browser.');
      const match = new RemoteMatch(link, link.state.you, start.mode, start.scoreLimit, start.state, MAPS[start.map]);
      g.applySettings(ownedOnly(loadSettings()));
      try {
        await g.useMap(start.map);
      } catch (error) {
        console.error('Could not load the map', error);
        return giveUp('Left the room: the map did not load. Check your connection and join again.');
      }
      // You may have left while the map was loading.
      if (game.current !== g || link.state.status === 'idle') return;
      g.beginOnline(match);
      setRemote(true);
      setHit(null);
      setHurts([]);
      setResult(null);
      g.setPreview(null);
      g.showMenu(false);
      resume();
    };
    link.onReturn = () => {
      const g = game.current;
      if (g) {
        g.input.enabled = false;
        g.begin(false);
      }
      document.pointerLockElement && document.exitPointerLock();
      setRemote(false);
      setTab('online');
      setPhase((now) => (now === 'loading' ? now : 'menu'));
    };
    link.onLost = () => {
      const g = game.current;
      if (g) {
        g.input.enabled = false;
        g.begin(false);
      }
      document.pointerLockElement && document.exitPointerLock();
      setRemote(false);
      setTab('online');
      setPhase((now) => (now === 'loading' ? now : 'menu'));
    };
    return () => link.leave();
  }, [resume]);
  // Saved at once, so starting a match straight after a change sees it.
  const change = useCallback((patch: Partial<Settings>) => {
    const next = { ...loadSettings(), ...patch };
    saveSettings(next);
    setSettings(next);
    game.current?.applySettings(next);
  }, []);

  /** Starts a match or practice with the saved settings. */
  const play = async (match: boolean, lesson = false) => {
    const g = game.current;
    if (!g || no3d) return setProblem('The game cannot start: 3D graphics are not available in this browser.');
    inMatch.current = match;
    // Starting a match of your own leaves any online room.
    session.current.leave();
    setRemote(false);
    const latest = ownedOnly(loadSettings());
    g.applySettings(latest);
    try {
      await g.useMap(latest.map);
    } catch (error) {
      console.error('Could not load the map', error);
      setProblem('The map did not load. Check your connection and try again.');
      return;
    }
    if (lesson) g.beginTutorial();
    else g.begin(match);
    setHit(null);
    setHurts([]);
    setKill(null);
    g.setPreview(null);
    g.showMenu(false);
    resume();
  };

  const deploy = useCallback(() => {
    setOverDown(false);
    game.current?.redeploy();
    setHit(null);
    setHurts([]);
    resume();
  }, [resume]);

  /** Changes sides and drops back into the match. */
  const switchTeam = () => {
    game.current?.switchTeam();
    setHurts([]);
    resume();
  };

  const leave = () => {
    const g = game.current;
    if (g) {
      g.report(false);
      g.begin(false);
    }
    if (remote) session.current.leave();
    setRemote(false);
    setTab('home');
    setPhase('menu');
  };

  /** After an online match: back to the room you are still in. */
  const rejoin = () => {
    game.current?.begin(false);
    setRemote(false);
    setTab('online');
    setPhase('menu');
  };

  const place = useCallback((at: HeroPlace | null) => game.current?.placeHero(at), []);
  const preview = useCallback((p: Preview) => game.current?.setPreview(p), []);

  return (
    <main className={TOUCH ? 'touch' : undefined}>
      <canvas ref={canvas} />
      {settings.showFps ? <Fps name={settings.name} /> : <Ping />}
      {problem && phase !== 'playing' && (
        <p className="problem" role="alert">
          {problem}
          <button aria-label="Close message" onClick={() => setProblem('')}>
            ✕
          </button>
        </p>
      )}
      {no3dCard && <NoGraphics close={() => setNo3dCard(false)} />}
      {phase === 'playing' && hud && <Hud hud={hud} onAirdrop={(gun) => game.current?.takeAirdrop(gun)} />}
      {phase === 'playing' && hud && loadSettings().emoteButton && (
        <button className="emote-button display" aria-label="Emote" onClick={() => game.current?.requestEmote()}>
          B · Emote
        </button>
      )}
      {TOUCH && phase === 'playing' && hud && game.current && <TouchControls input={game.current.input} hud={hud} pause={pause} />}
      {/* Your visor cracks as you go down. */}
      {phase === 'down' && (
        <svg className="death-crack" viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden>
          <path d="M62 24 L48 0 M62 24 L100 8 M62 24 L100 46 M62 24 L74 60 M62 24 L30 60 M62 24 L0 34 M62 24 L12 0 M50 14 L66 8 L82 17 L80 36 L68 44 L48 40 L44 26 L50 14" />
        </svg>
      )}
      {phase === 'playing' && hurts.length > 0 && (
        <div key={`edge-${hurts.at(-1)!.id}`} className="hurt-edge" style={{ '--strength': hurts.at(-1)!.strength } as CSSProperties} />
      )}
      {phase === 'playing' &&
        hurts.map(
          (hurt) =>
            hurt.angle !== null && (
              <div key={hurt.id} className="hurt" style={{ rotate: `${hurt.angle}rad` }} onAnimationEnd={() => setHurts((now) => now.filter((h) => h.id !== hurt.id))}>
                <i />
              </div>
            ),
        )}
      {/* The key restarts the fade for every hit. */}
      {phase === 'playing' && hit && (
        <div key={hit.id} className={`hit${hit.destroyed ? ' destroyed' : ''}${hit.crit ? ' crit' : ''}`}>
          <i />
          <i />
          <b>{hit.damage}</b>
        </div>
      )}
      {net.reconnecting && remote && (
        <p className="reconnect" role="status">
          Reconnecting…
        </p>
      )}
      {net.closing !== undefined && remote && (
        <p className="reconnect" role="status">
          Server updating. Back to the menu in {net.closing} s
        </p>
      )}
      {phase === 'playing' && kill && <KillBanner key={kill.id} kill={kill} />}
      {phase === 'menu' && named && tab === 'home' && <WhatsNew more={() => setTab('versions')} />}
      {home && !named && (
        <NameFirst
          save={(name) => {
            change({ name });
            markNamed();
            setNamed(true);
          }}
        />
      )}
      {home && (
        <Stage>
          <Menu
            tab={tab}
            open={setTab}
            profile={profile}
            refresh={() => setProfile(loadProfile())}
            loading={phase === 'loading'}
            blocked={no3d}
            play={play}
            settings={settings}
            change={change}
            preview={preview}
            online={{ state: net, session: session.current, code, setCode, you: netProfile }}
            place={place}
            drag={(dx, dy) => game.current?.hero.drag(dx, dy)}
          />
        </Stage>
      )}
      {phase === 'down' && down && <Redeploy down={down} settings={settings} change={change} deploy={deploy} leave={leave} switchTeam={switchTeam} watch={(on) => game.current?.watch(on) ?? null} skip={() => game.current?.skipReplay()} menu={() => setOverDown(true)} covered={overDown} code={remote ? net.room?.code : undefined} />}
      {phase === 'down' && overDown && <Pause settings={settings} change={change} resume={() => setOverDown(false)} leave={leave} online={remote} code={remote ? net.room?.code : undefined} />}
      {phase === 'results' && result && <Results result={result} again={remote ? rejoin : () => play(inMatch.current)} leave={leave} />}
      {phase === 'paused' && <Pause settings={settings} change={change} resume={resume} leave={leave} online={remote} code={net.room?.code} switchTeam={game.current?.canSwitchTeam ? switchTeam : undefined} />}
    </main>
  );
}

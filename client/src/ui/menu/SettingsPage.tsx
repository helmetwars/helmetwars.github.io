import { TUNABLE_MOVEMENT, tuneMovement } from '@helmet-wars/shared';
import { useEffect, useState } from 'react';
import { DEFAULT_SETTINGS, type Quality, type Settings } from '../../game/core/settings';
import { DEFAULT_BINDINGS } from '../../game/movement/input';
import { VIEWS, VIEW_IDS } from '../../game/player/views';
import { Icon, type IconName } from '../icons';
import { Panel, Rail, Soon, Title, type MenuProps } from './common';
import { RedeemBox } from './RedeemBox';

type Section = 'controls' | 'audio' | 'graphics' | 'access' | 'account' | 'codes';

export const CONTROLS: [string, string][] = [
  ['Move (runs forward)', 'W A S D'], ['Aim (hold)', 'Shift / right click'], ['Jump', 'Space'], ['Slide / hold breath', 'C / Ctrl'], ['Shoot', 'Left click / F'],
  ['Scope zoom', 'Wheel'], ['Weapons', '1 · 2 · wheel'], ['Tool swing', 'V'], ['Helmet ability', 'X'], ['Emote', 'B'], ['Reload', 'R'],
  ['Zipline', 'E'], ['Large map', 'M'], ['Change camera view', 'T'], ['Day / evening', 'L'], ['Pause', 'Esc'],
];

const QUALITY: Record<Quality, Partial<Settings>> = {
  low: { quality: 'low', shadows: false, glow: false, extraShading: false },
  medium: { quality: 'medium', shadows: true, glow: false, extraShading: false },
  high: { quality: 'high', shadows: true, glow: true },
};

type Props = Pick<MenuProps, 'settings' | 'change'>;

/** Redeem codes, in one place: a code is typed here, not only in the shop. */
function Codes({ refresh }: { refresh(): void }) {
  return (
    <Panel icon="sparkle" title="Codes">
      <p className="status">Type a redeem code to unlock an item. Each code works once per browser.</p>
      <RedeemBox refresh={refresh} />
    </Panel>
  );
}

function Slider({ label, value, shown, min, max, step, set }: { label: string; value: number; shown: string; min: number; max: number; step: number; set(v: number): void }) {
  return (
    <label className="slide">
      {label}
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(+e.target.value)} />
      <output>{shown}</output>
    </label>
  );
}

function Toggle({ label, on, set }: { label: string; on: boolean; set(v: boolean): void }) {
  return (
    <label className="toggle">
      {label}
      <input type="checkbox" role="switch" checked={on} onChange={(e) => set(e.target.checked)} />
    </label>
  );
}

/** Actions you can rebind, with their names on screen. */
const BINDABLE: [string, string][] = [
  ['forward', 'Forward'], ['back', 'Back'], ['left', 'Left'], ['right', 'Right'], ['jump', 'Jump'], ['aim', 'Aim'],
  ['slide', 'Slide / hold breath'], ['interact', 'Interact / zipline'], ['fire', 'Shoot'], ['reload', 'Reload'],
  ['weapon1', 'Weapon 1'], ['weapon2', 'Weapon 2'], ['weapon3', 'Weapon 3'], ['grenade', 'Grenade'],
  ['emote', 'Emote'], ['melee', 'Tool swing'], ['ability', 'Helmet ability'], ['decoy', 'Decoy'],
];

/** Pretty name for a key code, e.g. KeyW → W, Space → Space. */
const KEY_NAMES: Record<string, string> = {
  ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'Alt',
  Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
};
const keyName = (code: string) => KEY_NAMES[code] ?? code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Mouse(\d)/, 'Mouse $1');
/** "Ctrl or C"; the two Shift keys count once. */
const keyList = (codes: string[]) => [...new Set(codes.map(keyName))].join(' or ');

/** Keys you can press: each action can be rebound. Click an action, then press the new key. Esc cancels. */
export function Controls({ settings, change }: Props) {
  const [listening, setListening] = useState<string | null>(null);
  const current = (action: string): string[] => settings.keys[action] ?? DEFAULT_BINDINGS[action as keyof typeof DEFAULT_BINDINGS] ?? [];
  useEffect(() => {
    if (!listening) return;
    const key = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code !== 'Escape') change({ keys: { ...settings.keys, [listening]: [e.code] } });
      setListening(null);
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [listening, settings.keys, change]);
  return (
    <Panel icon="gamepad" title="Controls" className="controls">
      <div className="key-grid">
        {BINDABLE.map(([action, label]) => (
          <div key={action} className="key-row">
            <span>{label}</span>
            <button className={listening === action ? 'key-cap listening display' : 'key-cap display'} onClick={() => setListening(action)}>
              {listening === action ? 'Press a key…' : keyList(current(action))}
            </button>
          </div>
        ))}
      </div>
      <div className="key-extra">
        <span>Fixed</span>
        <span>Esc pause · T camera · M map · L day/evening</span>
        <button className="flat" onClick={() => change({ keys: {} })}>Reset keys</button>
      </div>
    </Panel>
  );
}

export function Mouse({ settings, change }: Props) {
  return (
    <Panel icon="mouse" title="Mouse">
      <Slider label="Sensitivity" value={settings.sensitivity} shown={settings.sensitivity.toFixed(1)} min={0.4} max={6} step={0.1} set={(sensitivity) => change({ sensitivity })} />
      <Slider label="Aim sensitivity" value={settings.adsSensitivity} shown={settings.adsSensitivity.toFixed(2)} min={0.3} max={2} step={0.05} set={(adsSensitivity) => change({ adsSensitivity })} />
      <Slider label="Field of view" value={settings.fov} shown={`${settings.fov}°`} min={70} max={110} step={1} set={(fov) => change({ fov })} />
    </Panel>
  );
}

export function Audio({ settings, change }: Props) {
  const rows = [['master', 'Master volume'], ['music', 'Music'], ['effects', 'Effects']] as const;
  return (
    <Panel icon="speaker" title="Audio">
      {rows.map(([key, label]) => (
        <Slider
          key={key}
          label={label}
          value={settings.volume[key]}
          shown={`${Math.round(settings.volume[key] * 100)}%`}
          min={0}
          max={1}
          step={0.05}
          set={(value) => change({ volume: { ...settings.volume, [key]: value } })}
        />
      ))}
    </Panel>
  );
}

/** Which camera you play from; T cycles through them in a match. */
export function ViewChoice({ settings, change }: Props) {
  return (
    <div className="segment views">
      <span>Camera view (T)</span>
      {VIEW_IDS.map((id) => (
        <button key={id} aria-pressed={settings.view === id} onClick={() => change({ view: id })}>
          {VIEWS[id].name}
        </button>
      ))}
    </div>
  );
}

export function Graphics({ settings, change }: Props) {
  return (
    <Panel icon="monitor" title="Graphics">
      <ViewChoice settings={settings} change={change} />
      <div className="segment">
        <span>Quality</span>
        {(['low', 'medium', 'high'] as const).map((q) => (
          <button key={q} aria-pressed={settings.quality === q} onClick={() => change(QUALITY[q])}>
            {q}
          </button>
        ))}
      </div>
      <Slider label="Brightness" value={settings.brightness} shown={`${Math.round(settings.brightness * 100)}%`} min={0.6} max={1.3} step={0.05} set={(brightness) => change({ brightness })} />
      <Toggle label="Fullscreen" on={!!document.fullscreenElement} set={(on) => void (on ? document.documentElement.requestFullscreen() : document.exitFullscreen()).catch(() => {})} />
      <Toggle label="FPS bar" on={settings.showFps} set={(showFps) => change({ showFps })} />
      <Toggle label="Shadows" on={settings.shadows} set={(shadows) => change({ shadows })} />
      <Toggle label="Lamp glow" on={settings.glow} set={(glow) => change({ glow })} />
      <Toggle label="Soft shading (slower)" on={settings.extraShading} set={(extraShading) => change({ extraShading })} />
      <Toggle label="Evening lighting" on={settings.dusk} set={(dusk) => change({ dusk })} />
    </Panel>
  );
}

/** How long an offline match runs. */
function MatchLength({ settings, change }: Props) {
  return (
    <Panel icon="clock" title="Match length">
      <div className="segment">
        {[1, 3, 5, 10, 15].map((minutes) => (
          <button key={minutes} className={settings.matchMinutes === minutes ? 'on' : ''} onClick={() => change({ matchMinutes: minutes })}>
            {minutes} min
          </button>
        ))}
      </div>
    </Panel>
  );
}

function Accessibility({ settings, change }: Props) {
  return (
    <Panel icon="person" title="Accessibility">
      <Toggle label="Weapon sway while moving" on={settings.cameraShake} set={(cameraShake) => change({ cameraShake })} />
      <Toggle label="Reduce menu motion" on={settings.reduceMotion} set={(reduceMotion) => change({ reduceMotion })} />
      <Toggle label="Show replays after an elimination" on={settings.replays} set={(replays) => change({ replays })} />
      <Toggle label="Show the emote button in matches" on={settings.emoteButton} set={(emoteButton) => change({ emoteButton })} />
      <Toggle label="Pick up dead helmets by walking over them" on={settings.autoPickHelmets} set={(autoPickHelmets) => change({ autoPickHelmets })} />
      <Toggle label="Dead players leave their helmet to take" on={settings.helmetDrops} set={(helmetDrops) => change({ helmetDrops })} />
      <div className="segment">
        <span>Colorblind mode</span>
        <Soon />
      </div>
    </Panel>
  );
}

function Account({ settings, change }: Props) {
  return (
    <Panel icon="person" title="Account">
      <label className="name">
        Display name
        <input maxLength={32} defaultValue={settings.name} key={settings.name} onBlur={(e) => change({ name: e.target.value.trim() || 'Player' })} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      </label>
      <button className="flat" disabled>
        <Icon name="lock" /> Sign in <Soon />
      </button>
      <p className="note">There are no accounts yet. Everything is saved in this browser.</p>
    </Panel>
  );
}

function Practice({ settings, change }: Props) {
  return (
    <Panel icon="target" title="Practice movement">
      {TUNABLE_MOVEMENT.map(({ key, label, min, max, step }) => {
        const value = tuneMovement(settings.movement)[key];
        return (
          <Slider
            key={key}
            label={label}
            value={value}
            shown={Number.isInteger(step) ? String(value) : value.toFixed(1)}
            min={min}
            max={max}
            step={step}
            set={(v) => change({ movement: { ...settings.movement, [key]: v } })}
          />
        );
      })}
      <button className="flat" onClick={() => change({ movement: {} })}>
        Standard movement
      </button>
      <p className="note">Used only in practice. Matches use standard movement.</p>
    </Panel>
  );
}

export function SettingsPage({ settings, change, refresh }: MenuProps) {
  const [section, setSection] = useState<Section>('controls');
  const props = { settings, change };
  const options: [Section, string, IconName][] = [
    ['controls', 'Controls', 'gamepad'], ['audio', 'Audio', 'speaker'],
    ['graphics', 'Graphics', 'monitor'], ['access', 'Accessibility', 'person'], ['account', 'Account', 'person'], ['codes', 'Codes', 'sparkle'],
  ];
  return (
    <>
      <Title name="Settings" />
      <Rail<Section> value={section} pick={setSection} options={options} />
      <button className="reset display" onClick={() => change({ ...DEFAULT_SETTINGS, name: settings.name, helmet: settings.helmet, skins: settings.skins, wrap: settings.wrap, weaponSkins: settings.weaponSkins, emote: settings.emote, tool: settings.tool, tracer: settings.tracer, finisher: settings.finisher, loadout: settings.loadout })}>
        <Icon name="reset" /> Reset to default
      </button>
      <div className="prefs">
        {section === 'controls' && <Controls {...props} />}
        {section === 'controls' && <Mouse {...props} />}
        {section === 'audio' && <Audio {...props} />}
        {section === 'access' && <MatchLength {...props} />}
        {section === 'graphics' && <Graphics {...props} />}
        {section === 'access' && <Accessibility {...props} />}
        {section === 'account' && <Account {...props} />}
        {section === 'codes' && <Codes refresh={refresh} />}
        {section === 'controls' && <Practice {...props} />}
      </div>
    </>
  );
}

import { MAPS, MAP_IDS, type MapId } from '@helmet-wars/shared';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons';

/** A game-styled dropdown. It opens upward, since the match setup sits at the bottom of the screen. */
export function Dropdown<T extends string>({ label, value, options, pick, off }: { label: string; value: T; options: { id: T; name: string; note?: string }[]; pick(value: T): void; off?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.id === value);
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLButtonElement>('li button[aria-selected="true"]')?.focus();
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [open]);
  const keys = (e: React.KeyboardEvent) => {
    if (!open) return;
    if (e.key === 'Escape') {
      setOpen(false);
      box.current?.querySelector('button')?.focus();
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const all = [...box.current!.querySelectorAll<HTMLButtonElement>('li button')];
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    all[(at + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length]?.focus();
  };
  return (
    <div className="choice" ref={box} onKeyDown={keys}>
      <span>{label}</span>
      <button type="button" className="chosen" aria-haspopup="listbox" aria-expanded={open} aria-label={`${label}: ${current?.name}`} disabled={off} onClick={() => setOpen(!open)}>
        {current?.name}
        {!off && <i aria-hidden />}
      </button>
      {open && !off && (
        <ul role="listbox" aria-label={label}>
          {options.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                role="option"
                aria-selected={o.id === value}
                onClick={() => {
                  pick(o.id);
                  setOpen(false);
                }}
              >
                <b>{o.name}</b>
                {o.note && <small>{o.note}</small>}
                {o.id === value && <Icon name="check" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Bots: on or off, and how many. `least` is above zero where the mode needs someone to fight, and
 * `most` is the room left once the people are counted.
 */
export function BotChoice({ count, least, most, pick, off }: { count: number; least: number; most: number; pick(count: number): void; off?: boolean }) {
  // What "On" goes back to.
  const last = useRef(count || 3);
  if (count) last.current = count;
  const on = count > 0;
  return (
    <div className="choice bots">
      <span>Bots</span>
      <div>
        <div className="switch" role="group" aria-label="Bots on or off">
          <button type="button" aria-pressed={on} disabled={off || most === 0} onClick={() => !on && pick(Math.min(most, last.current))}>
            On
          </button>
          <button type="button" aria-pressed={!on} disabled={off || least > 0} title={least > 0 ? 'This mode needs at least one bot until a friend joins' : undefined} onClick={() => pick(0)}>
            Off
          </button>
        </div>
        <div className={on ? 'stepper' : 'stepper idle'} role="group" aria-label="Number of bots">
          <button type="button" aria-label="One bot fewer" disabled={off || count <= Math.max(1, least)} onClick={() => pick(count - 1)}>
            −
          </button>
          <output>{count}</output>
          <button type="button" aria-label="One bot more" disabled={off || count >= most} onClick={() => pick(count + 1)}>
            +
          </button>
        </div>
      </div>
    </div>
  );
}

export const MAP_NOTES: Record<MapId, string> = { scrapyard: 'Cranes and containers', dunes: 'Tunnels, temple and ruins', frostbite: 'A snowed-in outpost', ridgeline: 'Long lanes for snipers' };

/** The maps as pictures, side by side. */
export function MapCards({ value, pick }: { value: MapId; pick(map: MapId): void }) {
  // With one map there is nothing to choose.
  if (MAP_IDS.length < 2) return null;
  return (
    <div className="map-cards" role="radiogroup" aria-label="Map">
      {MAP_IDS.map((id) => (
        <button key={id} role="radio" aria-checked={id === value} onClick={() => pick(id)}>
          <img src={`${import.meta.env.BASE_URL}ui/${id}.jpg`} alt="" />
          <b className="display">{MAPS[id].name}</b>
          <small>{MAP_NOTES[id]}</small>
        </button>
      ))}
    </div>
  );
}

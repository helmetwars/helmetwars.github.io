import { ITEMS, MAPS, type ItemKind, type MapId, type SolidKind } from '@helmet-wars/shared';
import { useEffect, useMemo, useRef } from 'react';
import type { MapState } from '../game/core/Game';

/** Pixels per side of the drawing; CSS decides how large it appears. */
const PIXELS = 640;
const HALF = 41;
const at = (metres: number) => ((metres + HALF) / (HALF * 2)) * PIXELS;
const span = (metres: number) => (metres / (HALF * 2)) * PIXELS;

/** Only the big shapes you steer by. Crates, barrels and other clutter are left off. */
const FILL: Partial<Record<SolidKind, string>> = {
  wall: '#11141b', building: '#c3c8d4', deck: '#78808f', ramp: '#78808f', container: '#8b93a6', containerPanel: '#8b93a6',
};

/** The only pickups worth finding on a map. */
const SHOWN: ItemKind[] = ['ammo'];

/** The yard itself never changes, so it is drawn once, from the same data as the collision. */
function drawYard(id: MapId): HTMLCanvasElement {
  const map = MAPS[id];
  const snow = MAPS[id] === MAPS.frostbite;
  const desert = MAPS[id] === MAPS.dunes;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PIXELS;
  const g = canvas.getContext('2d')!;
  g.fillStyle = snow ? '#8496b0' : desert ? '#7a5a38' : '#3a4050';
  g.fillRect(0, 0, PIXELS, PIXELS);
  for (const s of [...map.solids].sort((a, b) => a.max.y - b.max.y)) {
    // Roofs would hide the rooms underneath.
    let colour = FILL[s.kind];
    if (!colour) continue;
    // Under snow the shapes are drawn darker, to stand out against it.
    if (snow && s.kind !== 'wall') colour = s.kind === 'deck' || s.kind === 'ramp' ? '#4c5568' : '#2f4a6e';
    if (desert && s.kind !== 'wall') colour = s.kind === 'deck' || s.kind === 'ramp' ? '#b8895a' : '#e8cfa0';
    g.fillStyle = colour;
    g.fillRect(at(s.min.x), at(s.min.z), span(s.max.x - s.min.x), span(s.max.z - s.min.z));
  }
  g.fillStyle = '#35cfe0';
  g.fillStyle = '#ffd23f';
  for (const l of map.ladders) g.fillRect(at(l.position.x) - 2, at(l.position.z) - 2, 5, 5);
  g.fillStyle = '#35d2ff';
  for (const p of map.jumpPads) g.fillRect(at(p.min.x), at(p.min.z), span(p.max.x - p.min.x), span(p.max.z - p.min.z));
  g.strokeStyle = '#ffc62e';
  g.lineWidth = 3;
  g.setLineDash([12, 8]);
  for (const line of map.ziplines) {
    g.beginPath();
    g.moveTo(at(line.a.x), at(line.a.z));
    g.lineTo(at(line.b.x), at(line.b.z));
    g.stroke();
  }
  g.setLineDash([]);
  g.font = '800 30px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 5;
  g.strokeStyle = '#11141b';
  g.fillStyle = '#ffffff';
  // Codes are written on the ground only; the minimap shows just the team letters.
  for (const { text, x, z, size } of map.marks) {
    if (size !== undefined) continue;
    g.strokeText(text, at(x), at(z));
    g.fillText(text, at(x), at(z));
  }
  return canvas;
}

export function Minimap({ state, large }: { state: MapState; large: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const yard = useMemo(() => drawYard(state.id), [state.id]);

  useEffect(() => {
    const g = canvas.current!.getContext('2d')!;
    g.drawImage(yard, 0, 0);
    // The small map is drawn smaller, so its markers are drawn bigger.
    const k = large ? 1 : 1.6;
    const dot = (x: number, z: number, radius: number, colour: string) => {
      g.beginPath();
      g.arc(at(x), at(z), radius * k, 0, Math.PI * 2);
      g.fillStyle = colour;
      g.fill();
      g.lineWidth = 2.5;
      g.strokeStyle = '#11141b';
      g.stroke();
    };
    const text = (value: string, x: number, y: number, size: number, colour: string) => {
      g.font = `800 ${size}px sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 5;
      g.strokeStyle = '#11141b';
      g.strokeText(value, x, y);
      g.fillStyle = colour;
      g.fillText(value, x, y);
    };
    for (const p of state.pickups) {
      if (!SHOWN.includes(p.kind)) continue;
      dot(p.x, p.z, 7, ITEMS[p.kind].color);
    }
    if (large) {
      // A short key along the bottom, on its own strip.
      g.fillStyle = 'rgba(17, 20, 27, 0.92)';
      g.fillRect(0, PIXELS - 42, PIXELS, 42);
      SHOWN.forEach((kind, i) => {
        const x = 56 + i * 150;
        g.beginPath();
        g.arc(x, PIXELS - 22, 8, 0, Math.PI * 2);
        g.fillStyle = ITEMS[kind].color;
        g.fill();
        text(ITEMS[kind].name, x + 70, PIXELS - 21, 17, '#ffffff');
      });
    }

    // You: an arrow pointing where you look.
    g.save();
    g.translate(at(state.x), at(state.z));
    g.rotate(-state.yaw);
    g.beginPath();
    g.moveTo(0, -17 * k);
    g.lineTo(11 * k, 11 * k);
    g.lineTo(0, 5 * k);
    g.lineTo(-11 * k, 11 * k);
    g.closePath();
    g.fillStyle = '#ffffff';
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = '#11141b';
    g.stroke();
    g.restore();

    for (const ring of state.rings) {
      g.lineWidth = 6;
      g.strokeStyle = ring.color;
      g.beginPath();
      g.arc(at(ring.x), at(ring.z), 18 * k, 0, Math.PI * 2);
      g.stroke();
    }

    // Whoever wears the Overlord helmet is shown to everyone, with a pulsing ring.
    for (const holder of state.holders) {
      const pulse = (performance.now() / 900) % 1;
      g.lineWidth = 5;
      g.strokeStyle = `rgba(255, 196, 40, ${1 - pulse})`;
      g.beginPath();
      g.arc(at(holder.x), at(holder.z), (14 + pulse * 34) * k, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = 4;
      g.strokeStyle = '#ffc428';
      g.beginPath();
      g.arc(at(holder.x), at(holder.z), 19 * k, 0, Math.PI * 2);
      g.stroke();
      text(`\u265B ${holder.name} ${holder.seconds}s`, at(holder.x), at(holder.z) - 30 * k, 20 * (large ? 1 : 1.3), '#ffd23f');
    }
  }, [state, large, yard]);

  return <canvas ref={canvas} className={large ? 'minimap large' : 'minimap'} width={PIXELS} height={PIXELS} />;
}

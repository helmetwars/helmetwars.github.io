import { filter, level, noiseFrom } from './synth';

/**
 * Every sound that is not gunfire: footfalls, whooshes, knocks, chimes and horn calls. They are
 * built the way the real things behave (noise that is struck, rubbed or blown, and metal that
 * rings out of tune) rather than from plain electronic tones. Original, and made in code.
 */
export type Foley =
  | 'hit' | 'kill' | 'fanfare' | 'hurt' | 'death' | 'step' | 'jump' | 'land' | 'launch' | 'swing' | 'switch' | 'pickup' | 'click'
  | 'dash' | 'shield' | 'cloak' | 'shock' | 'boost' | 'mend' | 'rush' | 'leap' | 'steal' | 'evolve' | 'good' | 'bad' | 'won' | 'lost';

/** How many different takes of a sound there are, where repeating one would be noticed. */
export const TAKES: Partial<Record<Foley, number>> = { step: 6, hit: 4, hurt: 3, land: 3, swing: 3, jump: 3 };

class Sheet {
  readonly out: Float32Array;
  readonly random: () => number;
  readonly rate: number;

  constructor(rate: number, seconds: number, seed: number) {
    this.rate = rate;
    this.out = new Float32Array(Math.ceil(rate * seconds));
    this.random = noiseFrom(seed * 65537 + Math.round(seconds * 1000) + 7);
  }

  private write(at: number, seconds: number, sample: (t: number) => number): void {
    const start = Math.floor(at * this.rate);
    for (let i = 0; i < seconds * this.rate && start + i < this.out.length; i++) this.out[start + i]! += sample(i / this.rate);
  }

  /** A puff of noise through a moving filter: thuds, grit, cloth and air. */
  air(at: number, kind: 'low' | 'band' | 'high', from: number, to: number, attack: number, fade: number, loud: number, ragged = 0): void {
    const f = filter(this.rate, kind === 'band' ? 1.3 : 0.7);
    const length = attack + fade * 6;
    let rough = 1;
    let aim = 1;
    this.write(at, length, (t) => {
      // Uneven strength, as air and gravel really are.
      if (this.random() > 1 - 600 / this.rate) aim = 1 + this.random() * ragged;
      rough += (aim - rough) * 0.01;
      const swell = t < attack ? t / attack : Math.exp(-(t - attack) / fade);
      return f(this.random(), from * Math.pow(to / from, t / length))[kind] * swell * loud * rough;
    });
  }

  /** Something struck: a few out-of-tune notes dying at their own speeds. */
  ring(at: number, pitch: number, parts: readonly number[], fade: number, loud: number): void {
    const modes = parts.map((r, n) => ({ f: pitch * r * (1 + this.random() * 0.006), fade: fade / (1 + n * 0.7), loud: loud / (1 + n * 0.55), phase: this.random() * 3 }));
    this.write(at, fade * 6, (t) => {
      let sum = 0;
      for (const m of modes) sum += Math.sin(2 * Math.PI * m.f * t + m.phase) * Math.exp(-t / m.fade) * m.loud;
      return sum * Math.min(1, t / 0.0015);
    });
  }

  /** A heavy blow: a low skin that drops in pitch, with noise on the strike. */
  thud(at: number, pitch: number, fade: number, loud: number): void {
    let phase = 0;
    this.write(at, fade * 6, (t) => {
      phase += (2 * Math.PI * pitch * (1 + 0.9 * Math.exp(-t / 0.02))) / this.rate;
      return Math.sin(phase) * Math.exp(-t / fade) * loud * Math.min(1, t / 0.002);
    });
    this.air(at, 'low', pitch * 12, pitch * 3, 0.002, fade * 0.35, loud * 0.9, 0.6);
  }

  /** Brass: three players, each a little out, swelling into the note with breath and vibrato. */
  horn(at: number, note: number, seconds: number, loud: number): void {
    const f = 440 * Math.pow(2, note / 12);
    const players = [-1, 0, 1].map((n) => ({ detune: 1 + n * 0.004 + this.random() * 0.0015, phase: this.random(), sway: 4.6 + this.random() * 0.8, late: Math.abs(this.random()) * 0.018 }));
    const breath = filter(this.rate, 1);
    this.write(at, seconds + 0.25, (t) => {
      let sum = 0;
      for (const p of players) {
        const own = t - p.late;
        if (own < 0) continue;
        const shape = Math.min(1, own / 0.06) * (own < seconds ? 1 - 0.25 * (own / seconds) : 0.75 * Math.max(0, 1 - (own - seconds) / 0.2));
        // A small scoop up into the note.
        const bend = 1 - 0.025 * Math.exp(-own / 0.04) + 0.006 * Math.min(1, own * 2) * Math.sin(2 * Math.PI * p.sway * own);
        p.phase += (2 * Math.PI * f * p.detune * bend) / this.rate;
        // Louder playing is brighter playing.
        for (let h = 1; h <= 9; h++) sum += (Math.sin(p.phase * h) * Math.pow(shape, 1 + h * 0.22)) / (h * (1 + (h * h) / 22));
      }
      const blown = breath(this.random(), f * 3).band * Math.min(1, t / 0.03) * Math.exp(-t / (seconds * 0.8)) * 0.05;
      return (sum / 3 + blown) * loud;
    });
  }

  done(peak: number): Float32Array {
    const n = this.out.length;
    for (let i = 0; i < n; i++) this.out[i]! *= Math.min(1, (n - i) / (this.rate * 0.03));
    return level(this.out, peak);
  }
}

const METAL = [1, 1.59, 2.31, 3.07, 4.2] as const;
const GLASS = [1, 2.76, 5.4] as const;
const WOOD = [1, 2.45, 4.1] as const;

export function renderFoley(name: Foley, rate: number, seed: number): Float32Array {
  const sheet = (seconds: number) => new Sheet(rate, seconds, seed + name.length * 17 + name.charCodeAt(0));
  let s: Sheet;
  switch (name) {
    case 'hit':
      s = sheet(0.12);
      s.air(0, 'band', 2600, 900, 0.001, 0.012, 1, 0.8);
      s.ring(0, 420, WOOD, 0.014, 0.35);
      return s.done(0.5);
    case 'kill':
      s = sheet(0.9);
      s.thud(0, 85, 0.09, 1);
      s.air(0, 'band', 1800, 500, 0.002, 0.04, 0.8, 0.7);
      s.ring(0.03, 700, METAL, 0.13, 0.28);
      s.ring(0.11, 1050, GLASS, 0.16, 0.2);
      return s.done(0.75);
    case 'fanfare':
      s = sheet(1.1);
      s.thud(0, 70, 0.14, 0.7);
      s.horn(0, -7, 0.14, 0.5);
      s.horn(0.13, -3, 0.14, 0.55);
      for (const note of [0, -7, 5]) s.horn(0.27, note, 0.55, 0.5);
      s.air(0.27, 'high', 5000, 7000, 0.004, 0.18, 0.12);
      return s.done(0.6);
    case 'hurt':
      s = sheet(0.35);
      s.thud(0, 105, 0.05, 1);
      s.air(0, 'band', 1100, 350, 0.002, 0.03, 0.9, 0.9);
      s.ring(0.004, 260, METAL, 0.04, 0.22);
      return s.done(0.7);
    case 'death':
      s = sheet(1.7);
      s.thud(0, 55, 0.28, 1.2);
      s.air(0, 'low', 2200, 120, 0.004, 0.2, 0.9, 0.7);
      for (const [at, note] of [[0.08, -19], [0.38, -20], [0.68, -24]] as const) s.horn(at, note, 0.42, 0.55);
      return s.done(0.75);
    case 'step':
      s = sheet(0.18);
      // Heel, then the grit under it.
      s.air(0, 'low', 520 + s.random() * 140, 130, 0.003, 0.018, 1, 0.5);
      s.air(0.012 + Math.abs(s.random()) * 0.012, 'band', 1500 + s.random() * 500, 800, 0.004, 0.014, 0.4, 1);
      s.air(0.036, 'band', 2600, 1400, 0.002, 0.008, 0.16, 1);
      return s.done(0.55);
    case 'jump':
      s = sheet(0.3);
      s.air(0, 'band', 320 + s.random() * 80, 1100, 0.07, 0.04, 0.8, 0.5);
      s.air(0, 'low', 400, 150, 0.003, 0.02, 0.8, 0.4);
      return s.done(0.4);
    case 'land':
      s = sheet(0.35);
      s.thud(0, 72, 0.055, 1);
      s.air(0.01, 'band', 1300, 500, 0.003, 0.035, 0.6, 1);
      return s.done(0.7);
    case 'launch':
      s = sheet(0.85);
      s.thud(0, 62, 0.1, 0.8);
      s.ring(0, 240, METAL, 0.07, 0.3);
      s.air(0.02, 'band', 260, 2600, 0.18, 0.12, 1.1, 0.5);
      return s.done(0.65);
    case 'swing':
      s = sheet(0.32);
      s.air(0, 'band', 450 + s.random() * 120, 1900, 0.1, 0.028, 1, 0.4);
      s.air(0.08, 'band', 1700, 500, 0.01, 0.025, 0.5, 0.4);
      return s.done(0.55);
    case 'switch':
      s = sheet(0.25);
      s.air(0, 'band', 2200, 1200, 0.001, 0.008, 0.9, 0.8);
      s.ring(0, 900, METAL, 0.012, 0.35);
      s.air(0.04, 'band', 900, 1800, 0.03, 0.012, 0.2, 0.6);
      s.air(0.1, 'band', 1700, 900, 0.001, 0.009, 1, 0.8);
      s.ring(0.1, 640, METAL, 0.016, 0.4);
      return s.done(0.45);
    case 'pickup':
      s = sheet(0.9);
      s.air(0, 'band', 900, 2600, 0.02, 0.02, 0.18);
      s.ring(0, 784, GLASS, 0.16, 0.5);
      s.ring(0.075, 1175, GLASS, 0.2, 0.45);
      return s.done(0.45);
    case 'click':
      s = sheet(0.08);
      s.ring(0, 540, WOOD, 0.009, 0.6);
      s.air(0, 'band', 2400, 1600, 0.001, 0.004, 0.35);
      return s.done(0.26);
    case 'dash':
      s = sheet(0.6);
      s.air(0, 'band', 2400, 280, 0.06, 0.08, 1.2, 0.4);
      s.thud(0, 66, 0.06, 0.5);
      return s.done(0.65);
    case 'shield':
      s = sheet(1.1);
      s.thud(0, 58, 0.16, 0.8);
      s.ring(0, 310, METAL, 0.28, 0.45);
      s.air(0.02, 'band', 500, 1700, 0.2, 0.14, 0.5, 0.5);
      return s.done(0.6);
    case 'cloak':
      s = sheet(0.9);
      s.air(0, 'band', 3200, 220, 0.3, 0.08, 1, 0.3);
      s.ring(0.05, 1500, GLASS, 0.12, 0.12);
      return s.done(0.45);
    case 'shock':
      s = sheet(1);
      s.thud(0, 48, 0.2, 1);
      for (let i = 0; i < 26; i++) s.air(Math.abs(s.random()) * 0.35, 'high', 2500 + Math.abs(s.random()) * 4000, 2500, 0.001, 0.004, 0.7 * Math.abs(s.random()));
      s.air(0, 'low', 3000, 150, 0.003, 0.14, 0.7, 0.8);
      return s.done(0.75);
    case 'boost':
      s = sheet(0.9);
      s.air(0, 'band', 200, 2200, 0.35, 0.09, 1, 0.7);
      s.air(0, 'low', 150, 700, 0.3, 0.1, 0.8, 0.8);
      return s.done(0.6);
    case 'mend':
      s = sheet(0.9);
      s.ring(0, 523, GLASS, 0.2, 0.4);
      s.ring(0.1, 784, GLASS, 0.24, 0.4);
      s.air(0, 'band', 700, 2000, 0.2, 0.15, 0.3, 0.5);
      return s.done(0.5);
    case 'rush':
      s = sheet(0.7);
      s.air(0, 'band', 400, 3000, 0.25, 0.08, 1.1, 0.5);
      s.ring(0.05, 660, METAL, 0.12, 0.2);
      return s.done(0.55);
    case 'leap':
      s = sheet(0.7);
      s.thud(0, 80, 0.06, 0.7);
      s.air(0, 'band', 300, 1800, 0.2, 0.08, 1, 0.6);
      return s.done(0.6);
    case 'steal':
      s = sheet(1);
      s.thud(0, 90, 0.07, 0.8);
      s.ring(0, 430, METAL, 0.17, 0.5);
      s.horn(0.08, -7, 0.12, 0.4);
      s.horn(0.2, 0, 0.4, 0.45);
      return s.done(0.65);
    case 'evolve':
      s = sheet(1.2);
      for (let i = 0; i < 4; i++) {
        s.air(i * 0.075, 'band', 1400 + i * 350, 900, 0.001, 0.01, 0.8, 0.6);
        s.ring(i * 0.075, 500 + i * 120, METAL, 0.02, 0.3);
      }
      for (const note of [-12, -5, 0, 4]) s.horn(0.3, note, 0.5, 0.4);
      return s.done(0.65);
    case 'good':
      s = sheet(0.9);
      s.thud(0, 80, 0.08, 0.5);
      s.horn(0, -7, 0.16, 0.6);
      s.horn(0.17, 0, 0.36, 0.65);
      return s.done(0.55);
    case 'bad':
      s = sheet(0.9);
      s.thud(0, 55, 0.14, 0.7);
      s.horn(0, -14, 0.2, 0.6);
      s.horn(0.2, -15, 0.38, 0.65);
      return s.done(0.55);
    case 'won':
      s = sheet(2.4);
      for (const [at, note, long] of [[0, -7, 0.18], [0.2, -3, 0.18], [0.4, 0, 0.18]] as const) {
        s.thud(at, 62, 0.09, 0.6);
        s.horn(at, note, long, 0.55);
      }
      s.thud(0.62, 52, 0.3, 0.9);
      for (const note of [-19, -7, -3, 0, 5]) s.horn(0.62, note, 1.2, 0.4);
      s.air(0.62, 'high', 5500, 8000, 0.004, 0.32, 0.18);
      return s.done(0.7);
    case 'lost':
      s = sheet(2.2);
      s.thud(0, 48, 0.3, 1);
      for (const [at, notes] of [[0, [-12, -16]], [0.55, [-14, -19]], [1.1, [-19, -24]]] as const) {
        for (const note of notes) s.horn(at, note, 0.7, 0.45);
      }
      return s.done(0.65);
  }
}

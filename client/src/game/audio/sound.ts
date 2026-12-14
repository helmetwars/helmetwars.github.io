import { WEAPONS, type AbilityId, type WeaponId } from '@helmet-wars/shared';
import { TAKES as TAKES_OF, renderFoley, type Foley } from './foley';
import type { Mood } from './music';
import { noiseFrom, renderBlast, renderReload, renderShot } from './synth';

/**
 * Every sound in the game is made by its own code (see synth.ts and music.ts): nothing is downloaded
 * or recorded, so there is nothing to license. Browsers only allow sound after a first click or key press.
 */
export interface Volumes {
  master: number;
  music: number;
  effects: number;
}

export interface Place {
  x: number;
  y: number;
  z: number;
}

/** Further than this, a sound in the world is not heard. */
const EARSHOT = 55;

/** Different takes of each gunshot, so rapid fire does not sound like a machine copying itself. */
const TAKES = 3;
/** Music is worked out at a lower rate to keep that quick. */
const MUSIC_RATE = 32000;

export class Sound {
  private context: AudioContext | null = null;
  /** Muffles the game's sounds when you are hurt; wide open otherwise. */
  private air!: BiquadFilterNode;
  private master!: GainNode;
  private effects!: GainNode;
  private tunes!: GainNode;
  private volumes: Volumes = { master: 0.8, music: 0.4, effects: 0.8 };
  private listener: Place & { yaw: number } = { x: 0, y: 0, z: 0, yaw: 0 };
  private mood: Mood | 'off' = 'off';
  /** On the home screen nothing is heard. */
  private muted = true;
  /** The loop now playing. */
  private playing: { mood: Mood; source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private readonly loops = new Map<Mood, AudioBuffer>();
  private composer: Worker | null = null;
  private readonly composing = new Set<Mood>();
  private warming: ReturnType<typeof setTimeout> | undefined;
  private readonly samples = new Map<string, AudioBuffer>();
  /** Sounds started in the last instant, so a crowd of guns does not pile into one roar. */
  private recent = 0;

  constructor() {
    if (typeof window === 'undefined') return;
    const wake = () => this.wake();
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    // iPhones only allow sound from the end of a touch.
    window.addEventListener('touchend', wake);
  }

  private wake(): void {
    if (this.context) {
      if (this.context.state === 'suspended') void this.context.resume();
      this.play();
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    const c = (this.context = new AudioContext());
    const squash = c.createDynamicsCompressor();
    squash.threshold.value = -14;
    this.master = c.createGain();
    this.effects = c.createGain();
    this.tunes = c.createGain();
    this.effects.connect(this.master);
    // The space around you: a short echo off steel and concrete, which dry sounds lack.
    const room = c.createConvolver();
    room.buffer = this.roomOf(c);
    const wet = c.createGain();
    wet.gain.value = 0.22;
    this.tunes.connect(this.master);
    this.air = c.createBiquadFilter();
    this.air.type = 'lowpass';
    this.air.frequency.value = 20000;
    this.effects.disconnect();
    this.effects.connect(this.air).connect(this.master);
    this.effects.connect(room).connect(wet).connect(this.master);
    this.master.connect(squash).connect(c.destination);
    this.set(this.volumes);
    this.play();
    this.warm();
  }

  /** How a bang dies away in the yard: a few early slaps, then a darkening wash. */
  private roomOf(c: AudioContext): AudioBuffer {
    const buffer = c.createBuffer(2, Math.ceil(c.sampleRate * 1.1), c.sampleRate);
    for (let side = 0; side < 2; side++) {
      const data = buffer.getChannelData(side);
      const random = noiseFrom(911 + side);
      let held = 0;
      for (let i = 0; i < data.length; i++) {
        const t = i / c.sampleRate;
        held += (random() - held) * (0.15 + 0.6 * Math.exp(-t / 0.12));
        data[i] = t < 0.012 ? 0 : held * Math.exp(-t / 0.22) * 0.5;
      }
      for (const at of [0.017, 0.029, 0.043, 0.071]) data[Math.floor((at + side * 0.004) * c.sampleRate)] = 0.45 - at * 4;
    }
    return buffer;
  }

  /** Gets the gunshots ready a few at a time, so the first shot of each gun does not stutter. */
  private warm(): void {
    const waiting = (Object.keys(WEAPONS) as WeaponId[]).flatMap((weapon) => Array.from({ length: TAKES }, (_, take) => [weapon, take] as const));
    const next = () => {
      const job = waiting.shift();
      if (!job || !this.context) return;
      this.buffer(`${job[0]}-${job[1]}`, (rate) => renderShot(job[0], rate, job[1]));
      this.warming = setTimeout(next, 120);
    };
    this.warming = setTimeout(next, 120);
  }

  set(volumes: Volumes): void {
    this.volumes = volumes;
    if (!this.context) return;
    this.master.gain.value = volumes.master;
    this.effects.gain.value = volumes.effects;
    this.tunes.gain.value = volumes.music * 0.75 * (this.ducked ? 0.25 : 1);
    this.play();
  }

  /** Where you are and which way you face, for sounds in the world. */
  hear(at: Place, yaw: number): void {
    this.listener = { x: at.x, y: at.y, z: at.z, yaw };
  }

  private ducked = false;
  private muffled = false;

  /** Music falls back while you are down. */
  duck(on: boolean): void {
    if (on === this.ducked || !this.context) return;
    this.ducked = on;
    this.tunes.gain.setTargetAtTime(this.volumes.music * 0.75 * (on ? 0.25 : 1), this.context.currentTime, 0.12);
  }

  /** Everything sounds far off, as with your head ringing. */
  muffle(on: boolean): void {
    if (on === this.muffled || !this.context) return;
    this.muffled = on;
    this.air.frequency.setTargetAtTime(on ? 1100 : 20000, this.context.currentTime, 0.08);
  }

  /** Two soft low thumps. */
  heartbeat(): void {
    const c = this.context;
    if (this.muted || !c || c.state !== 'running') return;
    for (const [after, loud] of [[0, 0.5], [0.16, 0.34]] as const) {
      const tone = c.createOscillator();
      const gain = c.createGain();
      const at = c.currentTime + after;
      tone.frequency.setValueAtTime(68, at);
      tone.frequency.exponentialRampToValueAtTime(40, at + 0.12);
      gain.gain.setValueAtTime(loud, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.14);
      // Past the muffling, so it stays clear.
      tone.connect(gain).connect(this.master);
      tone.start(at);
      tone.stop(at + 0.15);
    }
  }

  /** The click of a trigger on an empty gun. */
  dry(): void {
    this.foley('click', undefined, 0.8, 1.7, false);
  }

  mute(muted: boolean): void {
    this.muted = muted;
  }

  /** 'menu' is a placeholder lobby loop (the owner's real track is not chosen yet). */
  music(mood: Mood | 'off'): void {
    if (mood === this.mood) return;
    this.mood = mood;
    this.play();
  }

  // ---------- Building blocks ----------
  /** Where a sound goes: quieter with distance and panned to its side. Null if out of earshot. */
  private out(at?: Place): AudioNode | null {
    const c = this.context;
    if (this.muted || !c || c.state !== 'running') return null;
    if (!at) return this.effects;
    const dx = at.x - this.listener.x;
    const dz = at.z - this.listener.z;
    const far = Math.hypot(dx, at.y - this.listener.y, dz);
    if (far > EARSHOT) return null;
    const near = c.createGain();
    near.gain.value = Math.min(1, 6 / (far + 5)) * (1 - far / EARSHOT);
    const side = c.createStereoPanner();
    side.pan.value = far < 0.5 ? 0 : Math.max(-1, Math.min(1, (dx * Math.cos(this.listener.yaw) - dz * Math.sin(this.listener.yaw)) / far));
    const air = c.createBiquadFilter();
    air.type = 'lowpass';
    air.frequency.value = Math.max(900, 16000 / (1 + far / 9));
    near.connect(air).connect(side).connect(this.effects);
    return near;
  }

  private buffer(key: string, make: (rate: number) => Float32Array): AudioBuffer {
    const c = this.context!;
    let buffer = this.samples.get(key);
    if (!buffer) {
      const data = make(c.sampleRate);
      buffer = c.createBuffer(1, data.length, c.sampleRate);
      buffer.getChannelData(0).set(data);
      this.samples.set(key, buffer);
    }
    return buffer;
  }

  private sample(to: AudioNode, key: string, make: (rate: number) => Float32Array, loud: number, speed = 1): void {
    const c = this.context!;
    const buffer = this.buffer(key, make);
    const source = c.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = speed;
    const gain = c.createGain();
    gain.gain.value = loud;
    source.connect(gain).connect(to);
    source.start();
  }

  /** One of the game's other sounds, never quite the same twice. */
  private foley(name: Foley, at?: Place, loud = 1, speed = 1, vary = true): void {
    const to = this.out(at);
    if (!to) return;
    const take = Math.floor(Math.random() * (TAKES_OF[name] ?? 1));
    this.sample(to, `${name}-${take}`, (rate) => renderFoley(name, rate, take), loud, speed * (vary ? 0.96 + Math.random() * 0.08 : 1));
  }

  // ---------- Weapons ----------
  shot(weapon: WeaponId, at?: Place): void {
    const now = this.context?.currentTime ?? 0;
    if (at && now - this.recent < 0.025) return;
    const to = this.out(at);
    if (!to) return;
    if (at) this.recent = now;
    const take = Math.floor(Math.random() * TAKES);
    // Distant guns get a lift, so a fight across the map can still be heard.
    this.sample(to, `${weapon}-${take}`, (rate) => renderShot(weapon, rate, take), at ? 1.3 : 0.75, 0.97 + Math.random() * 0.06);
  }

  /** The magazine out, the fresh one in, and the action. */
  reload(seconds: number): void {
    const to = this.out();
    if (to) this.sample(to, `reload-${seconds.toFixed(2)}`, (rate) => renderReload(rate, seconds, 1), 0.7);
  }

  switch(): void {
    this.foley('switch');
  }

  swing(at?: Place): void {
    this.foley('swing', at);
  }

  // ---------- Fighting ----------
  hit(): void {
    this.foley('hit');
  }

  /** Your elimination: a blow and a ring of metal, pitched higher the longer your streak. */
  kill(streak: number): void {
    this.foley('kill', undefined, 1, Math.pow(2, Math.min(streak - 1, 8) / 24));
  }

  fanfare(): void {
    this.foley('fanfare');
  }

  hurt(): void {
    this.foley('hurt');
  }

  /** A heavy hit on you: the hit take, dropped low so it reads as the helmet cracking. */
  crack(): void {
    this.foley('hit', undefined, 1.4, 0.55);
  }

  death(): void {
    this.foley('death');
  }

  explosion(at?: Place): void {
    const to = this.out(at);
    if (!to) return;
    const take = Math.floor(Math.random() * 2);
    this.sample(to, `blast-${take}`, (rate) => renderBlast(rate, take), at ? 1.4 : 0.9, 0.92 + Math.random() * 0.14);
  }

  // ---------- Moving ----------
  step(at?: Place): void {
    // Other helmets are a little louder than your own, so you can hear them coming.
    this.foley('step', at, at ? 1.5 : 0.4);
  }

  jump(at?: Place): void {
    this.foley('jump', at, at ? 1 : 0.6);
  }

  land(at?: Place): void {
    this.foley('land', at);
  }

  launch(at?: Place): void {
    this.foley('launch', at);
  }

  // ---------- Things ----------
  pickup(): void {
    this.foley('pickup');
  }

  ability(id: AbilityId, at?: Place): void {
    this.foley(id, at);
  }

  steal(): void {
    this.foley('steal');
  }

  evolve(): void {
    this.foley('evolve');
  }

  objective(good: boolean): void {
    this.foley(good ? 'good' : 'bad');
  }

  result(won: boolean): void {
    this.foley(won ? 'won' : 'lost');
  }

  click(): void {
    this.foley('click', undefined, 1, 1, false);
  }

  // ---------- Music ----------
  /** Starts the loop for the current mood, fading out the one before. */
  private play(): void {
    const c = this.context;
    if (!c) return;
    const wanted = this.mood === 'off' || this.volumes.music <= 0 ? null : this.mood;
    if (this.playing?.mood === wanted || (!wanted && !this.playing)) return;
    const now = c.currentTime;
    if (this.playing) {
      this.playing.gain.gain.setTargetAtTime(0, now, 0.25);
      this.playing.source.stop(now + 1.5);
      this.playing = null;
    }
    if (!wanted) return;
    const buffer = this.loops.get(wanted);
    // Not written yet: it starts as soon as it is ready.
    if (!buffer) return this.compose(wanted);
    const source = c.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0, c.currentTime);
    gain.gain.setTargetAtTime(1, c.currentTime, 0.2);
    source.connect(gain).connect(this.tunes);
    source.start();
    this.playing = { mood: wanted, source, gain };
  }

  private compose(mood: Mood): void {
    if (this.composing.has(mood) || typeof Worker === 'undefined') return;
    this.composing.add(mood);
    if (!this.composer) {
      this.composer = new Worker(new URL('./music.worker.ts', import.meta.url), { type: 'module' });
      this.composer.onmessage = ({ data }: MessageEvent<{ mood: Mood; sides: [Float32Array, Float32Array] }>) => {
        const c = this.context;
        if (!c) return;
        const buffer = c.createBuffer(2, data.sides[0].length, MUSIC_RATE);
        data.sides.forEach((side, i) => buffer.getChannelData(i).set(side));
        this.loops.set(data.mood, buffer);
        this.composing.delete(data.mood);
        this.play();
      };
    }
    this.composer.postMessage({ mood, rate: MUSIC_RATE });
  }

  dispose(): void {
    clearTimeout(this.warming);
    this.composer?.terminate();
    this.composer = null;
    this.composing.clear();
    void this.context?.close();
    this.context = null;
    this.playing = null;
    this.loops.clear();
    this.samples.clear();
  }
}

export const sound = new Sound();

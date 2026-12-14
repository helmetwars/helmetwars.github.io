import { clamp, emptyInput, type InputCommand } from '@helmet-wars/shared';
import { lockMouse } from '../core/mouse';
import { TOUCH, TOUCH_LOOK } from '../core/touch';

export type Action = 'forward' | 'back' | 'left' | 'right' | 'jump' | 'aim' | 'slide' | 'interact' | 'fire' | 'reload' | 'weapon1' | 'weapon2' | 'weapon3' | 'grenade' | 'emote' | 'melee' | 'ability' | 'decoy' | 'burn';

/** Key codes per action. C doubles for slide because browsers reserve Ctrl+W. */
export const DEFAULT_BINDINGS: Record<Action, string[]> = {
  forward: ['KeyW'],
  back: ['KeyS'],
  left: ['KeyA'],
  right: ['KeyD'],
  jump: ['Space'],
  // Right click aims too. Running is automatic when moving forward without aiming.
  aim: ['ShiftLeft', 'ShiftRight'],
  slide: ['ControlLeft', 'ControlRight', 'KeyC'],
  interact: ['KeyE'],
  // F stands in for the left button when the mouse is not captured.
  fire: ['KeyF', 'Mouse0'],
  reload: ['KeyR'],
  weapon1: ['Digit1'],
  weapon2: ['Digit2'],
  weapon3: ['Digit3'],
  grenade: ['KeyQ'],
  emote: ['KeyB'],
  melee: ['KeyV'],
  ability: ['KeyX'],
  decoy: ['KeyH'],
  burn: ['KeyG'],
};

const MAX_PITCH = Math.PI / 2 - 0.02;

/** Collects keyboard and mouse state and turns it into one InputCommand per simulation tick. */
export class PlayerInput {
  yaw = 0;
  pitch = 0;
  private rightHeld = false;
  /** Mouse turn speed while zoomed, relative to normal. */
  aimScale = 0.65;
  private scroll = 0;
  /** True while Shift or the right mouse button is held. */
  get aiming(): boolean {
    return this.enabled && (this.rightHeld || this.touched.has('aim') || this.bindings.aim.some((code) => this.held.has(code)));
  }

  /** Gameplay keys are ignored while a menu is open. */
  enabled = false;
  private readonly held = new Set<string>();
  /** Keys pressed since the last tick, so a tap shorter than one tick still registers. */
  private readonly tapped = new Set<string>();
  private readonly abort = new AbortController();
  /** On-screen buttons being held, and those tapped since the last tick. */
  private readonly touched = new Set<Action>();
  private readonly touchTaps = new Set<Action>();
  /** The on-screen stick. */
  private stickX = 0;
  private stickZ = 0;

  /** An on-screen button went down or came up. */
  hold(action: Action, down: boolean): void {
    if (!down) {
      this.touched.delete(action);
      return;
    }
    if (!this.enabled) return;
    this.touched.add(action);
    this.touchTaps.add(action);
  }

  stick(x: number, z: number): void {
    this.stickX = x;
    this.stickZ = z;
  }

  /** A finger dragged this many pixels to look. */
  look(dx: number, dy: number): void {
    this.turn(dx * TOUCH_LOOK, dy * TOUCH_LOOK);
  }

  wheel(step: number): void {
    if (this.enabled) this.scroll = Math.sign(step);
  }

  /** A controller's stick turns by an angle; your sensitivity scales it around the usual value. */
  turnBy(yaw: number, pitch: number): void {
    if (!this.enabled) return;
    const scale = (this.sensitivity() / 2.2) * (this.aiming ? this.aimScale : 1);
    this.yaw -= yaw * scale;
    this.pitch = clamp(this.pitch - pitch * scale, -MAX_PITCH, MAX_PITCH);
  }

  private turn(dx: number, dy: number): void {
    if (!this.enabled) return;
    const scale = (this.sensitivity() / 1000) * (this.aiming ? this.aimScale : 1);
    this.yaw -= dx * scale;
    this.pitch = clamp(this.pitch - dy * scale, -MAX_PITCH, MAX_PITCH);
  }

  constructor(
    private readonly target: HTMLElement,
    private readonly sensitivity: () => number,
    private bindings: Record<Action, string[]> = DEFAULT_BINDINGS,
  ) {
    const { signal } = this.abort;
    window.addEventListener(
      'keydown',
      (e) => {
        if (!this.enabled || !Object.values(this.bindings).flat().includes(e.code)) return;
        e.preventDefault();
        this.held.add(e.code);
        if (!e.repeat) this.tapped.add(e.code);
      },
      { signal },
    );
    window.addEventListener('keyup', (e) => this.held.delete(e.code), { signal });
    window.addEventListener('blur', () => this.reset(), { signal });
    window.addEventListener(
      'mousemove',
      (e) => {
        if (!this.enabled) return;
        // Touch screens make imitation mouse events; the on-screen controls handle fingers.
        if (TOUCH) return;
        // Without pointer lock (it can be refused), dragging with the left button still looks around.
        if (document.pointerLockElement !== this.target && !(e.buttons & 1)) return;
        this.turn(e.movementX, e.movementY);
      },
      { signal },
    );
    window.addEventListener(
      'mousedown',
      (e) => {
        if (TOUCH) return;
        this.rightHeld ||= this.enabled && e.button === 2;
        // The middle and side buttons can be bound to anything; the side ones must not turn the page back.
        const extra = `Mouse${e.button}`;
        if (e.button !== 0 && e.button !== 2 && this.enabled && Object.values(this.bindings).flat().includes(extra)) {
          e.preventDefault();
          this.held.add(extra);
          this.tapped.add(extra);
        }
        if (!this.enabled || e.button !== 0) return;
        if (document.pointerLockElement === this.target) {
          this.held.add('Mouse0');
          this.tapped.add('Mouse0');
        } else {
          // Without pointer lock a left drag looks around, so it must not fire; ask to capture the mouse instead.
          lockMouse(this.target);
        }
      },
      { signal },
    );
    window.addEventListener(
      'mouseup',
      (e) => {
        if (e.button === 2) this.rightHeld = false;
        if (e.button !== 2) this.held.delete(`Mouse${e.button}`);
        if (e.button > 2) e.preventDefault();
      },
      { signal },
    );
    window.addEventListener('wheel', (e) => this.enabled && e.deltaY && (this.scroll = Math.sign(e.deltaY)), { signal });
    target.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  }

  /** Replaces the keys each action answers to. Takes effect at once. */
  setBindings(bindings: Record<Action, string[]>): void {
    this.bindings = bindings;
  }

  private isDown(action: Action): boolean {
    return this.touched.has(action) || this.touchTaps.has(action) || this.bindings[action].some((code) => this.held.has(code) || this.tapped.has(code));
  }

  /** True if `action` was pressed since the last tick. Call before sample(). */
  pressed(action: Action): boolean {
    return this.touchTaps.has(action) || this.bindings[action].some((code) => this.tapped.has(code));
  }

  sample(): InputCommand {
    const input: InputCommand = {
      ...emptyInput(this.yaw),
      pitch: this.pitch,
      moveX: clamp(Number(this.isDown('right')) - Number(this.isDown('left')) + this.stickX, -1, 1),
      moveZ: clamp(Number(this.isDown('forward')) - Number(this.isDown('back')) + this.stickZ, -1, 1),
      jump: this.isDown('jump'),
      // Pushing the stick well forward runs, as holding W does.
      sprint: (this.isDown('forward') || this.stickZ > 0.8) && !this.aiming,
      crouch: this.isDown('slide'),
      ads: this.aiming,
      fire: this.isDown('fire'),
      reload: this.isDown('reload'),
      slot: ['weapon1', 'weapon2', 'weapon3'].findIndex((a) => this.pressed(a as Action)),
    };
    this.tapped.clear();
    this.touchTaps.clear();
    return input;
  }

  /** One step up or down the weapon list from the mouse wheel, once. */
  takeScroll(): number {
    const step = this.scroll;
    this.scroll = 0;
    return step;
  }

  reset(): void {
    this.held.clear();
    this.tapped.clear();
    this.rightHeld = false;
    this.touched.clear();
    this.touchTaps.clear();
    this.stickX = this.stickZ = 0;
  }

  dispose(): void {
    this.abort.abort();
  }
}

import { SWING_SECONDS, swingPose } from '../weapons/swingPose';
import { HITBOX, MOVEMENT, type EmoteId, type WeaponId } from '@helmet-wars/shared';
import * as THREE from 'three';
import { contactTexture } from '../maps/environment';
import { speech, symbol } from '../core/labels';
import { Breakage, type Broken } from './breakage';
import { EMOTE_SECONDS, FLAIR, emotePose } from './emotes';
import type { Kit } from './helmet';

/** From the character sheet: the helmet floats this far above the ground. */
const HOVER = 0.25;
/** Half the height of a helmet model. */
const HALF = 0.64;

/**
 * A floating helmet holding its blaster, as other players would see it. Idle float, movement tilt
 * and bob, jump stretch and landing squash. Looks only: the shared hitbox never changes.
 */
export class PlayerModel {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly gun = new THREE.Group();
  private readonly tool = new THREE.Group();
  private swung = 9;
  /** The speech bubble of an emote. */
  private readonly said = new THREE.Sprite();
  private readonly sparks = Array.from({ length: 9 }, () => new THREE.Sprite());
  private cloaked = false;
  /** Tool brawl: the tool is held in place of a gun. */
  private brawl = false;
  private readonly breakage = new Breakage();
  /** A faint copy shown instead of the helmet while cloaked. */
  private readonly ghost = new THREE.Group();
  private readonly bubble = new THREE.Mesh(
    new THREE.SphereGeometry(1.02, 32, 20),
    new THREE.MeshBasicMaterial({ color: '#5cc8ff', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  private readonly shadow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private clock = 0;
  private squash = 0;
  private lean = 0;
  private lastY = 0;
  private lift = 0;
  private wasGrounded = true;
  private performing: EmoteId | undefined;
  private performed = 0;

  constructor() {
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(HITBOX.radius * 2.55, HITBOX.radius * 2.55).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: contactTexture(), color: '#1c1428', transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }),
    );
    this.shadow.position.y = 0.03;
    // Held low on the right and out in front, so it shows from behind too.
    this.gun.position.set(-0.68, -0.28, 0.5);
    this.gun.scale.setScalar(1.05);
    this.tool.position.set(-0.78, -0.2, 0.35);
    this.tool.visible = false;
    this.ghost.visible = this.bubble.visible = false;
    this.body.add(this.head, this.gun, this.tool, this.ghost, this.bubble);
    this.said.position.y = 2.75;
    this.said.visible = false;
    for (const spark of this.sparks) spark.visible = false;
    this.root.add(this.body, this.shadow, this.said, ...this.sparks);
    this.root.visible = false;
  }

  setKit(kit: Kit, weapon: WeaponId = 'ripper'): void {
    this.head.clear();
    this.gun.clear();
    const helmet = kit.helmet.clone();
    this.head.add(helmet);
    this.breakage.wear(helmet);
    this.ghost.clear();
    const faint = kit.helmet.clone();
    const shimmer = new THREE.MeshBasicMaterial({ color: '#bfd8ff', transparent: true, opacity: 0.07, depthWrite: false });
    faint.traverse((node) => node instanceof THREE.Mesh && (node.material = shimmer));
    this.ghost.add(faint);
    this.gun.add(kit.guns[weapon].clone());
    this.tool.clear();
    this.tool.add(kit.tool.clone());
  }

  /** How broken the helmet is, from 0 to 1. Returns pieces that have just come off. */
  setDamage(damage: number): Broken[] {
    return this.breakage.set(damage);
  }

  /** Ability effects. `own` keeps your cloaked helmet a little easier to see. */
  setEffects(cloaked: boolean, shielded: boolean): void {
    this.head.visible = this.gun.visible = !cloaked;
    this.ghost.visible = cloaked;
    this.shadow.visible = !cloaked;
    this.bubble.visible = shielded && !cloaked;
    this.cloaked = cloaked;
  }

  setBrawl(brawl: boolean): void {
    this.brawl = brawl;
  }

  swing(): void {
    this.swung = 0;
  }

  /** The bubble pops in, and the emote's symbols circle up around the helmet. */
  private celebrate(lift: number): void {
    const t = this.performed;
    const pop = Math.min(1, t / 0.28);
    const size = 1 + 2.7 * (pop - 1) ** 3 + 1.7 * (pop - 1) ** 2;
    this.said.scale.set(2.5 * size, 0.78 * size, 1);
    this.said.position.y = 2.75 + lift * 0.5 + Math.sin(t * 5) * 0.05;
    const on = !!this.performing && t < EMOTE_SECONDS;
    this.sparks.forEach((spark, i) => {
      spark.visible = on;
      if (!on) return;
      const life = (t * 0.85 + i / this.sparks.length) % 1;
      const angle = (i / this.sparks.length) * Math.PI * 2 + t * 2.2;
      const wide = 0.75 + life * 0.55;
      spark.position.set(Math.cos(angle) * wide, 0.5 + life * 2, Math.sin(angle) * wide);
      spark.scale.setScalar(0.46 * Math.sin(life * Math.PI));
    });
  }

  /** Performs an emote, with what it says in a bubble overhead. */
  perform(emote: EmoteId, line: string): void {
    this.performing = emote;
    this.performed = 0;
    this.said.material.map?.dispose();
    this.said.material.dispose();
    this.said.material = speech(line);
    const material = symbol(...FLAIR[emote]);
    this.sparks[0]!.material.map?.dispose();
    this.sparks[0]!.material.dispose();
    for (const spark of this.sparks) spark.material = material;
  }

  /** The gun jumps back when it fires. */
  fire(): void {
    this.gun.position.z = 0.4;
  }

  update(x: number, y: number, z: number, yaw: number, pitch: number, speed: number, grounded: boolean, height: number, dt: number): void {
    this.root.position.set(x, y, z);
    // Yaw 0 looks toward -Z.
    this.root.rotation.y = yaw + Math.PI;
    this.clock += dt * (1 + speed * 0.12);
    const ease = (rate: number) => 1 - Math.exp(-rate * dt);
    if (dt > 0) this.lift = THREE.MathUtils.lerp(this.lift, THREE.MathUtils.clamp((y - this.lastY) / dt / 12, -1, 1), ease(12));
    this.lastY = y;
    if (grounded && !this.wasGrounded) this.squash = 0.22;
    this.wasGrounded = grounded;
    this.squash *= Math.exp(-9 * dt);
    this.lean = THREE.MathUtils.lerp(this.lean, Math.min(1, speed / MOVEMENT.sprintSpeed), ease(8));
    const stretch = grounded ? 0 : Math.abs(this.lift) * 0.08;
    const bob = Math.sin(this.clock * 3.2) * (0.035 + this.lean * 0.025);
    // Crouching sinks the helmet toward the ground to match the shorter hitbox.
    const duck = (MOVEMENT.standHeight - height) * 0.62;
    const tall = 1 - this.squash + stretch;
    this.body.position.y = HOVER + HALF * tall - duck + bob;
    this.body.scale.set(1 + this.squash * 0.55 - stretch * 0.4, tall, 1 + this.squash * 0.55 - stretch * 0.4);
    this.body.rotation.set(this.lean * 0.24 - (grounded ? 0 : this.lift * 0.18), 0, Math.sin(this.clock * 1.6) * 0.03);
    this.head.rotation.x = -pitch * 0.35;
    this.gun.rotation.x = -pitch * 0.8 - this.body.rotation.x;
    this.gun.position.z = THREE.MathUtils.lerp(this.gun.position.z, 0.5, ease(14));
    this.shadow.material.opacity = grounded ? 0.55 : 0.25;
    this.swung += dt;
    const t = this.swung / SWING_SECONDS;
    this.tool.visible = (t < 1 || this.brawl) && !this.cloaked;
    this.gun.visible = (t >= 0.82 || t < 0) && !this.cloaked && !this.brawl;
    // The same curve as in first person: how far the tool is tipped, back to forward.
    const swing = t < 1 ? swingPose(t) : null;
    this.tool.rotation.set(swing ? -swing[3] * 1.35 - 0.1 : 0.35, 0, swing ? 0.25 + swing[5] * 0.4 : 0.25);
    // The whole helmet winds up and throws itself into it.
    const twist = swing ? Math.sin(Math.PI * 2 * Math.min(1, t * 1.15)) * (1 - t) : 0;
    this.body.rotation.x += swing ? Math.max(0, -twist) * 0.35 : 0;
    this.performed += dt;
    // The line stays up a moment longer than the move.
    this.said.visible = !!this.performing && this.performed < EMOTE_SECONDS + 0.8;
    const pose = emotePose(this.performing, this.performed / EMOTE_SECONDS);
    this.body.position.y += pose.lift;
    this.body.rotation.x += pose.pitch;
    this.body.rotation.y = pose.turn - twist * 0.6;
    this.body.rotation.z += pose.roll;
    this.body.scale.multiplyScalar(pose.grow);
    this.body.scale.y *= 1 + pose.stretch;
    this.body.scale.x *= 1 - pose.stretch * 0.5;
    this.body.scale.z *= 1 - pose.stretch * 0.5;
    this.celebrate(pose.lift);
  }
}

import * as THREE from 'three';
import type { EmoteId } from '@helmet-wars/shared';
import { Breakage } from './breakage';
import { EMOTE_SECONDS, emotePose } from './emotes';
import { shard } from './shard';

/** Screen area of the helmet portrait in CSS pixels from the bottom left. Matches .portrait in styles.css. */
export const PORTRAIT = { left: 24, bottom: 24, size: 122 } as const;

/** Your HUD size, shared by the picture drawn here and the frame around it. */
export const hudScale = { value: 1 };

/** A small live view of your own helmet, drawn over the game. */
export class HelmetPortrait {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 10);
  private readonly holder = new THREE.Group();
  private lastYaw = 0;
  private turn = 0;
  private clock = 0;
  private readonly breakage = new Breakage();
  /** Pieces falling out of the picture. */
  private falling: ReturnType<typeof shard>[] = [];
  private hurt = 0;
  /** Shakes briefly when you are hit. */
  private jolt = 0;

  constructor() {
    this.scene.background = new THREE.Color('#2b3140');
    this.camera.position.set(0, 0.2, 3.6);
    this.camera.lookAt(0, 0, 0);
    const key = new THREE.DirectionalLight('#ffe6c4', 2.4);
    key.position.set(-1.5, 2, 2);
    const rim = new THREE.DirectionalLight('#7fb8ff', 1.6);
    rim.position.set(2, 0.5, -1.5);
    this.scene.add(new THREE.HemisphereLight('#cfdcff', '#7a5a52', 1.4), key, rim, this.holder);
  }

  private performing: EmoteId | undefined;
  private performed = 0;

  /** Your portrait acts out your emote, so you see it without leaving your own view. */
  perform(emote: EmoteId): void {
    this.performing = emote;
    this.performed = 0;
  }

  setHelmet(helmet: THREE.Object3D): void {
    this.holder.clear();
    this.holder.add(helmet);
    this.breakage.wear(helmet);
  }

  setDamage(damage: number): void {
    if (damage > this.hurt + 0.01) this.jolt = 1;
    this.hurt = damage;
    for (const piece of this.breakage.set(damage)) {
      const falling = shard(piece, -2);
      this.falling.push(falling);
      this.scene.add(falling.mesh);
    }
  }

  /** The helmet leans with your turns, so it feels like yours. */
  update(yaw: number, pitch: number, dt: number): void {
    this.clock += dt;
    const swing = THREE.MathUtils.clamp(Math.atan2(Math.sin(yaw - this.lastYaw), Math.cos(yaw - this.lastYaw)) * 8, -0.7, 0.7);
    this.lastYaw = yaw;
    this.turn = THREE.MathUtils.lerp(this.turn, swing, 1 - Math.exp(-8 * dt));
    for (const piece of this.falling) piece.step(dt);
    this.falling = this.falling.filter((piece) => {
      if (piece.mesh.position.y > -2) return true;
      piece.mesh.removeFromParent();
      return false;
    });
    this.jolt *= Math.exp(-7 * dt);
    this.performed += dt;
    const pose = emotePose(this.performing, this.performed / EMOTE_SECONDS);
    this.holder.rotation.set(-pitch * 0.35 + pose.pitch, -0.55 + this.turn + Math.sin(this.clock * 0.9) * 0.12 + pose.turn, Math.sin(this.clock * 55) * 0.22 * this.jolt + pose.roll);
    // The picture is small, so the jumps are kept inside it.
    this.holder.position.y = pose.lift * 0.32;
    const size = 1 + (pose.grow - 1) * 0.5;
    this.holder.scale.set(size * (1 - pose.stretch * 0.4), size * (1 + pose.stretch * 0.8), size * (1 - pose.stretch * 0.4));
  }

  render(renderer: THREE.WebGLRenderer): void {
    const left = PORTRAIT.left * hudScale.value;
    const bottom = PORTRAIT.bottom * hudScale.value;
    const size = PORTRAIT.size * hudScale.value;
    const full = renderer.getSize(new THREE.Vector2());
    renderer.setScissorTest(true);
    renderer.setScissor(left, bottom, size, size);
    renderer.setViewport(left, bottom, size, size);
    renderer.render(this.scene, this.camera);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, full.x, full.y);
  }
}

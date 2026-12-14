import { HEIST, OBJECTIVES, warlordOf, type HelmetId, type Match } from '@helmet-wars/shared';
import * as THREE from 'three';
import { loadHelmet } from '../player/helmet';
import { SIDE_COLORS } from '../core/teams';

const TEAM = SIDE_COLORS;

const glow = (color: string, opacity: number) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });

/** A flat ring on the ground with a faint column of light above it. */
function marker(radius: number, height: number, color: string): THREE.Group {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.86, radius, 48).rotateX(-Math.PI / 2), glow(color, 0.85));
  ring.position.y = 0.06;
  const column = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.93, radius * 0.93, height, 48, 1, true), glow(color, 0.12));
  column.position.y = height / 2;
  group.add(ring, column);
  return group;
}

const paintOf = (group: THREE.Group, color: string) => group.traverse((n) => n instanceof THREE.Mesh && (n.material as THREE.MeshBasicMaterial).color.set(color));

/** A small floating helmet over a ring: a fallen one, or a side's helmet to be captured. */
function trophy(helmet: HelmetId, size: number, color: string, paint?: Record<string, string>): { root: THREE.Group; head: THREE.Group; ring: THREE.Group } {
  const root = new THREE.Group();
  const head = new THREE.Group();
  const ring = marker(0.75, 0.9, color);
  root.add(ring, head);
  loadHelmet(helmet, paint).then(
    (model) => {
      const copy = model.clone();
      copy.scale.setScalar(size);
      head.add(copy);
    },
    (error) => console.warn(`Could not load the ${helmet} helmet:`, error),
  );
  return { root, head, ring };
}

/** Everything lying about that a mode is played for: fallen helmets, the hill and the two flags. */
export class ModeView {
  readonly group = new THREE.Group();
  private readonly drops = new Map<number, ReturnType<typeof trophy>>();
  private flags: ReturnType<typeof trophy>[] = [];
  private bases: THREE.Group[] = [];
  private hill: THREE.Group | null = null;
  private compactor: THREE.Group | null = null;
  private beam: THREE.Mesh | null = null;
  /** Helmet Heist towers, by player. `key` is what is in them. */
  private readonly towers = new Map<string, { root: THREE.Group; key: string }>();
  private clock = 0;

  /** The stack over someone's head: drawn only, so it changes nothing about hitting them. */
  private tower(id: string, helmets: HelmetId[]): THREE.Group {
    const key = helmets.join();
    let tower = this.towers.get(id);
    if (tower?.key === key) return tower.root;
    if (tower) this.group.remove(tower.root);
    const root = new THREE.Group();
    helmets.forEach((helmet, i) => {
      loadHelmet(helmet).then(
        (model) => {
          const copy = model.clone();
          copy.scale.setScalar(0.42);
          copy.position.y = i * 0.46;
          root.add(copy);
        },
        (error) => console.warn(`Could not load the ${helmet} helmet:`, error),
      );
    });
    this.towers.set(id, (tower = { root, key }));
    this.group.add(root);
    return root;
  }

  private heist(match: Match | null, you: string): void {
    const compactor = match?.objective.compactor;
    if (compactor) {
      if (!this.compactor) this.group.add((this.compactor = marker(HEIST.radius, 14, '#4dff7a')));
      this.compactor.position.set(compactor.position.x, compactor.position.y, compactor.position.z);
      this.compactor.visible = compactor.open > 0;
    } else if (this.compactor) {
      this.group.remove(this.compactor);
      this.compactor = null;
    }
    const warlord = compactor ? warlordOf(match!.players.values()) : null;
    if (warlord && warlord.id !== you) {
      if (!this.beam) {
        this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 30, 12, 1, true), glow('#ffd447', 0.35));
        this.group.add(this.beam);
      }
      this.beam.visible = true;
      this.beam.position.set(warlord.move.position.x, warlord.move.position.y + 17, warlord.move.position.z);
    } else if (this.beam) this.beam.visible = false;
    const shown = new Set<string>();
    for (const p of compactor ? match!.players.values() : []) {
      // Your own stack is shown on screen instead, and a cloaked player keeps theirs hidden.
      if (p.id === you || !p.alive || p.cloak > 0 || !p.stack.length) continue;
      shown.add(p.id);
      const root = this.tower(p.id, p.stack.map((s) => s.helmet));
      root.position.set(p.move.position.x, p.move.position.y + 2, p.move.position.z);
      // It sways as they go.
      root.rotation.z = Math.sin(this.clock * 3 + p.stack.length) * 0.05;
      root.rotation.y = p.yaw;
      root.visible = true;
    }
    for (const [id, tower] of this.towers) {
      if (shown.has(id)) continue;
      tower.root.visible = false;
      if (!match?.players.has(id)) {
        this.group.remove(tower.root);
        this.towers.delete(id);
      }
    }
  }

  sync(match: Match | null, you: string, dt: number): void {
    this.clock += dt;
    const bob = Math.sin(this.clock * 3) * 0.12;
    const here = new Set<number>();
    for (const drop of match?.drops ?? []) {
      here.add(drop.id);
      let view = this.drops.get(drop.id);
      if (!view) {
        view = trophy(drop.helmet, 0.48, '#ffd23f');
        this.drops.set(drop.id, view);
        this.group.add(view.root);
      }
      view.root.position.set(drop.position.x, drop.position.y, drop.position.z);
      view.head.position.y = 0.75 + bob;
      view.head.rotation.y = this.clock * 1.8;
      // Blinks as it is about to vanish.
      view.root.visible = drop.ttl > 4 || Math.sin(this.clock * 14) > -0.3;
    }
    for (const [id, view] of this.drops) {
      if (here.has(id)) continue;
      this.group.remove(view.root);
      this.drops.delete(id);
    }
    this.heist(match, you);
    const hill = match?.objective.hill;
    if (hill) {
      if (!this.hill) this.group.add((this.hill = marker(OBJECTIVES.hillRadius, 3.2, '#ffffff')));
      this.hill.position.set(hill.position.x, hill.position.y, hill.position.z);
      const mine = match!.players.get(you);
      const holder = hill.holder;
      paintOf(this.hill, !holder ? '#ffffff' : holder.startsWith('team:') ? TEAM[Number(holder.slice(5))]! : holder === mine?.id ? '#ffd23f' : '#ff4a3a');
    } else if (this.hill) {
      this.group.remove(this.hill);
      this.hill = null;
    }
    const flags = match?.objective.flags ?? [];
    if (flags.length && !this.flags.length) {
      for (const flag of flags) {
        const color = TEAM[flag.team]!;
        const view = trophy('knight', 0.75, color, { HW_PaintSteel: color, HW_PaintOffWhite: '#ffffff', HW_Gold: '#ffd23f' });
        const base = marker(OBJECTIVES.flagReach, 6, color);
        this.flags.push(view);
        this.bases.push(base);
        this.group.add(view.root, base);
      }
    } else if (!flags.length && this.flags.length) {
      for (const view of this.flags) this.group.remove(view.root);
      for (const base of this.bases) this.group.remove(base);
      this.flags = [];
      this.bases = [];
    }
    flags.forEach((flag, i) => {
      const view = this.flags[i]!;
      const carried = !!flag.carrier;
      view.root.position.set(flag.position.x, flag.position.y, flag.position.z);
      view.head.position.y = (carried ? 3.1 : 1.1) + bob;
      view.head.rotation.y = this.clock;
      // Your own view is not filled by what you carry.
      view.root.visible = flag.carrier !== you;
      view.ring.visible = !carried;
      this.bases[i]!.position.set(flag.home.x, flag.home.y, flag.home.z);
    });
  }
}

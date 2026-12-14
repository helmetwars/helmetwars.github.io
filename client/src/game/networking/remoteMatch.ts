import {
  FREE_FOR_ALL,
  Match,
  type MapDefinition,
  TICK_DT,
  YOU,
  createMoveState,
  createWeaponState,
  type HelmetId,
  MODES,
  abilityOf,
  playerHeight,
  stepBody,
  vec3,
  type ArenaEvent,
  type ArenaSnapshot,
  type Blast,
  type Body,
  type HitTarget,
  type MatchEvent,
  type ModeId,
  type MoveState,
  type NetInput,
  type NetPlayer,
  type PlayerState,
  type PracticeEvent,
  type PracticeState,
  type ServerMessage,
  type Vec3,
} from '@helmet-wars/shared';
import type { Session } from './session';

/** Others are drawn this far behind the newest news, in ticks, so their movement stays smooth. */
const DELAY = 7;
/** A prediction further from the server than this (metres) is corrected. */
const TOLERANCE = 0.2;

interface Sent {
  seq: number;
  input: NetInput;
  /** Where you predicted you would be after it. */
  position: Vec3;
}

export interface RemoteEvents {
  match: MatchEvent[];
  practice: PracticeEvent[];
  blasts: Blast[];
  push: Vec3 | null;
  /** You just came back to life, here. */
  spawned: { position: Vec3; yaw: number } | null;
}

const copy = (m: MoveState): MoveState => ({ ...m, position: { ...m.position }, velocity: { ...m.velocity } });
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * A match that is really running on the server. It keeps a local picture of it for drawing and for
 * the screens, predicts your own movement, and corrects that when the server disagrees. Nothing
 * here decides damage, score or items.
 */
export class RemoteMatch {
  /** A picture of the server's match. It is never stepped here. */
  readonly match: Match;
  you!: PlayerState;
  /** Cosmetics other people are wearing, by player id. */
  readonly looks = new Map<string, { skin: string; wrap: string; tool: string; tracer: string; finisher: string }>();
  private readonly updates: Extract<ServerMessage, { t: 'state' }>[] = [];
  private snapshots: ArenaSnapshot[] = [];
  private pending: Sent[] = [];
  private seq = 0;
  private renderTick: number;
  private dead = false;
  private firedAt = -1;
  private usedAt = -1;
  private clock = 0;

  constructor(
    private readonly session: Session,
    private readonly myId: string,
    readonly mode: ModeId,
    scoreLimit: number,
    first: ArenaSnapshot,
    private readonly map: MapDefinition,
  ) {
    this.match = new Match(map, { ...FREE_FOR_ALL, scoreLimit, rules: MODES[mode].rules });
    this.renderTick = first.tick;
    this.snapshots = [first];
    this.picture(first);
    session.onState = (update) => {
      this.updates.push(update);
      // A hidden tab can fall far behind: keep the latest few seconds.
      if (this.updates.length > 120) this.updates.shift();
    };
  }

  /** Where the server put you at the start. */
  get start(): { move: MoveState; yaw: number } {
    return { move: copy(this.snapshots[0]!.you!.move), yaw: this.you.yaw };
  }

  targets(): HitTarget[] {
    return [...this.match.players.values()]
      .filter((p) => !p.external && p.alive && !this.match.allies(this.you, p))
      .map((p) => ({ id: p.id, position: p.move.position, height: playerHeight(p.move) }));
  }

  /** Tells the server what you did this tick, and remembers it until the server has caught up. */
  send(input: NetInput, position: Vec3): void {
    const seq = ++this.seq;
    this.pending.push({ seq, input, position: { ...position } });
    if (this.pending.length > 180) this.pending.shift();
    if (input.fire) this.firedAt = this.clock;
    if (input.ability) this.usedAt = this.clock;
    this.session.send({ t: 'input', seq, seen: this.renderTick, input });
  }

  switchTeam(): void {
    this.session.send({ t: 'switch' });
  }

  emote(emote: string): void {
    this.session.send({ t: 'emote', emote });
  }

  deploy(loadout: PracticeState['weapon']['loadout'], helmet: HelmetId, tool: string, ability: string): void {
    this.session.send({ t: 'deploy', loadout: [...loadout], helmet, tool, ability });
  }

  /** Takes in the news: updates the picture, your items and your position, and returns what happened. */
  sync(body: Body, practice: PracticeState): RemoteEvents {
    this.clock += TICK_DT;
    const out: RemoteEvents = { match: [], practice: [], blasts: [], push: null, spawned: null };
    let newest: ArenaSnapshot | null = null;
    for (const update of this.updates.splice(0)) {
      newest = update.state;
      this.snapshots.push(update.state);
      for (const event of update.events) this.sort(event, update.state, out);
    }
    if (this.snapshots.length > 30) this.snapshots.splice(0, this.snapshots.length - 30);
    if (newest) this.adopt(newest, body, practice, out);
    this.animate();
    return out;
  }

  /** Renames you to "you", so the rest of the game need not know your online id. */
  private name(id: string): string {
    return id === this.myId ? YOU : id;
  }

  private sort(event: ArenaEvent, state: ArenaSnapshot, out: RemoteEvents): void {
    if (event.kind === 'blast') out.blasts.push({ ...event.blast, owner: this.name(event.blast.owner) });
    else if (event.kind === 'push') out.push = event.push;
    else if (event.kind === 'item') out.practice.push(event.event);
    else {
      const e = { ...event.event } as MatchEvent;
      if ('playerId' in e) e.playerId = this.name(e.playerId);
      if ('victimId' in e) e.victimId = this.name(e.victimId);
      if ('attackerId' in e && e.attackerId !== null) e.attackerId = this.name(e.attackerId);
      if (e.type === 'ended') e.winnerIds = e.winnerIds.map((id) => this.name(id));
      if (e.type === 'spawn' && e.playerId === YOU && state.you) {
        out.spawned = { position: { ...state.you.move.position }, yaw: state.players.find((p) => p.id === this.myId)!.yaw };
        this.pending = [];
      }
      out.match.push(e);
    }
  }

  /** Brings names, scores and health up to date. Positions of others are eased in separately. */
  private picture(state: ArenaSnapshot): void {
    this.match.timeLeft = state.timeLeft;
    this.match.ended = state.ended;
    state.teamScores.forEach((score, i) => (this.match.teamScores[i] = score));
    const present = new Set<string>();
    for (const p of state.players) {
      const id = this.name(p.id);
      present.add(id);
      let player = this.match.players.get(id);
      if (!player) player = this.add(id, p);
      Object.assign(player, {
        name: p.name, helmet: p.helmet, team: p.team, isBot: p.isBot, health: p.health, alive: p.alive,
        respawnTimer: p.respawnTimer, kills: p.kills, deaths: p.deaths, damageDealt: p.damageDealt, damageTaken: p.damageTaken, streak: p.streak, overlord: p.overlord, cloak: p.cloak, guard: p.guard,
      });
      this.looks.set(id, { skin: p.skin, wrap: p.wrap, tool: p.tool, tracer: p.tracer, finisher: p.finisher });
      if (id === YOU) this.you = player;
      if (player.weapon.loadout[0] !== p.weapon) player.weapon = createWeaponState(0, [p.weapon]);
    }
    for (const id of [...this.match.players.keys()]) if (!present.has(id)) this.match.players.delete(id);
    // What the mode is fought over, with your server name turned back into "you".
    this.match.drops = state.drops;
    const objective = state.objective;
    if (objective.hill?.holder === this.myId) objective.hill.holder = YOU;
    for (const flag of objective.flags ?? []) if (flag.carrier === this.myId) flag.carrier = YOU;
    if (objective.boss) objective.boss = this.name(objective.boss);
    Object.assign(this.match.objective, objective);
    state.players.forEach((p, i) => {
      const player = this.match.players.get(this.name(p.id));
      // Whose helmet is whose, with your server name turned back into "you".
      const stack = (state.stacks?.[i] ?? []).map((s) => ({ helmet: s.helmet, owner: this.name(s.owner) }));
      if (player) Object.assign(player, { points: state.points[i] ?? 0, vigor: p.vigor, stack, banking: state.banking?.[i] ?? 0 });
    });
  }

  private add(id: string, p: NetPlayer): PlayerState {
    const player = this.match.addPlayer(id, p.name, { external: id === YOU, helmet: p.helmet, team: p.team, loadout: [p.weapon] });
    player.move = createMoveState(p.position);
    player.yaw = p.yaw;
    return player;
  }

  /** Your own state is the server's, with movement replayed on top for inputs still on their way. */
  private adopt(state: ArenaSnapshot, body: Body, practice: PracticeState, out: RemoteEvents): void {
    this.picture(state);
    practice.pickups = state.pickups.map((p) => ({ ...p, life: p.life < 0 ? Infinity : p.life }));
    practice.destructibles.forEach((d, i) => (d.cooldown = state.broken[i] ?? 0));
    practice.grenades = state.grenades;
    practice.smokes = state.smokes;
    const mine = state.you;
    if (!mine) return;
    Object.assign(practice, {
      health: mine.health, shield: mine.shield, boosts: { ...mine.boosts }, overlord: mine.overlord,
      carried: mine.carried, carriedKind: mine.carriedKind, slow: mine.slow, rush: mine.rush,
    });
    // Which ability you carry is the server's say.
    this.you.swap = mine.swap || undefined;
    if (mine.swap) this.you.home = this.you.helmet;
    // Just after you use it, keep your own countdown until the server's news includes the use.
    if (this.clock - this.usedAt > 0.5 || mine.abilityWait > 0) this.you.abilityWait = mine.abilityWait;
    // Ammo is predicted while you shoot; the server's count is taken once things settle.
    const w = practice.weapon;
    // A mode decides what you carry: take the server's.
    if (w.loadout.join() !== mine.loadout.join()) practice.weapon = createWeaponState(0, mine.loadout);
    else if (this.clock - this.firedAt > 0.5 || out.spawned) {
      w.ammo = [...mine.ammo];
      w.reserve = [...mine.reserve];
    }
    // An evolution fills the magazine at once.
    if (practice.weapon.tier !== mine.tier) {
      practice.weapon.tier = mine.tier;
      practice.weapon.ammo = [...mine.ammo];
      practice.weapon.reserve = [...mine.reserve];
    }

    const me = state.players.find((p) => p.id === this.myId)!;
    const sent = this.pending.find((s) => s.seq === mine.ack);
    this.pending = this.pending.filter((s) => s.seq > mine.ack);
    if (!me.alive) {
      this.dead = true;
      return;
    }
    if (this.dead || out.spawned) {
      this.dead = false;
      return;
    }
    if (!sent) return;
    const p = mine.move.position;
    const off = Math.hypot(sent.position.x - p.x, sent.position.y - p.y, sent.position.z - p.z);
    if (off <= TOLERANCE && !!mine.zip === !!body.zip) return;
    body.move = copy(mine.move);
    body.zip = mine.zip ? { ...mine.zip } : null;
    body.zipJumpHeld = mine.zipJumpHeld;
    for (const s of this.pending) {
      stepBody(this.map, body, practice, s.input, s.input.interact, TICK_DT, undefined, abilityOf(this.you));
      s.position = { ...body.move.position };
    }
  }

  /** Places everyone else where they were a moment ago, between two snapshots. */
  private animate(): void {
    const latest = this.snapshots[this.snapshots.length - 1]!.tick;
    // Run steadily, drifting toward the intended delay; jump only if far out.
    const wanted = latest - DELAY;
    this.renderTick += 1 + Math.max(-0.25, Math.min(0.25, (wanted - this.renderTick) * 0.05));
    if (Math.abs(wanted - this.renderTick) > 30) this.renderTick = wanted;
    this.renderTick = Math.min(this.renderTick, latest);
    let i = this.snapshots.length - 1;
    while (i > 0 && this.snapshots[i - 1]!.tick >= this.renderTick) i--;
    const b = this.snapshots[i]!;
    const a = this.snapshots[Math.max(0, i - 1)]!;
    const t = b.tick > a.tick ? Math.max(0, Math.min(1, (this.renderTick - a.tick) / (b.tick - a.tick))) : 1;
    for (const to of b.players) {
      const player = this.match.players.get(this.name(to.id));
      if (!player || player.external) continue;
      const from = a.players.find((p) => p.id === to.id) ?? to;
      // A respawn is a jump, not a glide.
      const glide = Math.hypot(to.position.x - from.position.x, to.position.z - from.position.z) < 6 ? t : 1;
      player.move.position = vec3(
        mix(from.position.x, to.position.x, glide), mix(from.position.y, to.position.y, glide), mix(from.position.z, to.position.z, glide),
      );
      player.move.velocity = { ...to.velocity };
      player.move.crouched = to.crouched;
      player.move.grounded = to.grounded;
      player.yaw = to.yaw;
      player.pitch = to.pitch;
    }
  }
}

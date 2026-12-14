import type { MapDefinition } from '@helmet-wars/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Christmas decorations: strings of lights and wreaths on the outer walls, and little trees on top
 * of them. All of it sits where nobody can walk or shoot through, so it never affects play.
 */

const BULBS = ['#ff4b4b', '#ffd23f', '#46e06a', '#4fd8ff'];
const SPAN = 5;

export function festive(map: MapDefinition): THREE.Group {
  const group = new THREE.Group();
  const bulbs: { at: THREE.Vector3; colour: string }[] = [];
  const wire: number[] = [];
  // Still shapes, gathered by colour so each colour is one draw call.
  const parts = new Map<string, THREE.BufferGeometry[]>();
  const add = (colour: string, shape: THREE.BufferGeometry, matrix: THREE.Matrix4) => {
    const copy = shape.index ? shape.toNonIndexed() : shape.clone();
    copy.deleteAttribute('uv');
    copy.applyMatrix4(matrix);
    let list = parts.get(colour);
    if (!list) parts.set(colour, (list = []));
    list.push(copy);
  };

  const ring = new THREE.TorusGeometry(0.55, 0.17, 6, 18);
  const ball = new THREE.SphereGeometry(1, 8, 6);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const cone = new THREE.ConeGeometry(1, 1, 9);
  const star = new THREE.OctahedronGeometry(1);

  for (const wall of map.solids.filter((s) => s.kind === 'boundary')) {
    const alongX = wall.max.x - wall.min.x > wall.max.z - wall.min.z;
    const [from, to] = alongX ? [wall.min.x, wall.max.x] : [wall.min.z, wall.max.z];
    const [near, far] = alongX ? [wall.min.z, wall.max.z] : [wall.min.x, wall.max.x];
    // The face that looks into the yard, and which way is inwards.
    const face = Math.abs(near) < Math.abs(far) ? near : far;
    const inward = -Math.sign(face);
    const top = wall.min.y;
    const start = from + 1;
    const length = to - from - 2;
    /** A point so far along the wall, so high, and so far out from its face. */
    const point = (along: number, y: number, out: number) =>
      alongX ? new THREE.Vector3(along, y, face + inward * out) : new THREE.Vector3(face + inward * out, y, along);
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), alongX ? 0 : Math.PI / 2);
    const place = (at: THREE.Vector3, x: number, y: number, z: number, spin = turn) => new THREE.Matrix4().compose(at, spin, new THREE.Vector3(x, y, z));

    const swags = Math.max(1, Math.round(length / SPAN));
    for (let s = 0; s < swags; s++) {
      let last: THREE.Vector3 | null = null;
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        const here = point(start + ((s + t) * length) / swags, top - 0.25 - Math.sin(t * Math.PI) * 0.55, 0.32);
        if (last) wire.push(last.x, last.y, last.z, here.x, here.y, here.z);
        last = here;
        if (i % 2 === 1) bulbs.push({ at: here.clone().setY(here.y - 0.1), colour: BULBS[bulbs.length % BULBS.length]! });
      }
    }

    // Wreaths, each with a red bow and a few berries.
    const wreaths = Math.max(1, Math.round(length / 16));
    for (let w = 0; w < wreaths; w++) {
      const along = start + ((w + 0.5) * length) / wreaths;
      const y = top - 1.9;
      add('#2f7d4a', ring, place(point(along, y, 0.3), 1, 1, 1));
      for (const side of [-1, 1]) {
        const tilt = turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), side * 0.5));
        add('#d8313c', box, place(point(along + side * 0.2, y - 0.55, 0.5), 0.34, 0.17, 0.1, tilt));
        add('#d8313c', box, place(point(along + side * 0.11, y - 0.82, 0.48), 0.1, 0.36, 0.06, tilt));
      }
      add('#ffd23f', ball, place(point(along, y - 0.55, 0.56), 0.11, 0.11, 0.11));
      for (const angle of [0.6, 2.5, 4.1]) add('#d8313c', ball, place(point(along + Math.cos(angle) * 0.55, y + Math.sin(angle) * 0.55, 0.47), 0.08, 0.08, 0.08));
    }

    // Little trees standing on the wall, with a star and baubles.
    const trees = Math.max(1, Math.round(length / 20));
    for (let n = 0; n < trees; n++) {
      const along = start + ((n + 0.5) * length) / trees + 4;
      const stand = (y: number, out = 0) => point(along, top + y, -0.5 + out);
      add('#6b4a32', box, place(stand(0.2), 0.3, 0.4, 0.3));
      for (const [y, wide, tall] of [[0.9, 0.95, 1.2], [1.55, 0.74, 1], [2.1, 0.52, 0.85]] as const) add('#2f7d4a', cone, place(stand(y), wide, tall, wide));
      add('#ffd23f', star, place(stand(2.75), 0.24, 0.3, 0.12));
      for (const [dx, y, out, colour] of [[-0.45, 0.75, 0.6, '#d8313c'], [0.4, 1.05, 0.55, '#ffd23f'], [-0.15, 1.5, 0.55, '#4fd8ff'], [0.25, 1.95, 0.4, '#d8313c']] as const) {
        add(colour, ball, place(point(along + dx, top + y, -0.5 + out), 0.12, 0.12, 0.12));
      }
    }
  }

  for (const [colour, list] of parts) {
    const merged = mergeGeometries(list);
    if (merged) group.add(new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color: colour, roughness: 0.75, flatShading: true })));
  }
  const line = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
  group.add(new THREE.LineSegments(line, new THREE.LineBasicMaterial({ color: '#1f3b2a' })));
  // Bulbs keep their own colour in any light, so they read as lit.
  const lights = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 6, 5), new THREE.MeshBasicMaterial({ toneMapped: false }), bulbs.length);
  const colour = new THREE.Color();
  bulbs.forEach((bulb, i) => {
    lights.setMatrixAt(i, new THREE.Matrix4().setPosition(bulb.at));
    lights.setColorAt(i, colour.set(bulb.colour));
  });
  group.add(lights);
  return group;
}

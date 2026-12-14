import { createRng, type MapDefinition } from '@helmet-wars/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { festive } from './festive';

/**
 * Sky, distant scenery, ground and lighting. The yard is matched to the Scrapyard reference art;
 * a snow theme swaps the colours, plants pines beyond the walls and lets snow fall.
 */

export type Mood = 'day' | 'dusk';

/** Camera exposure at the standard brightness setting. */
export const EXPOSURE = 0.92;

const MOODS = {
  day: {
    haze: '#c3c6cf', works: ['#66789a', '#7d8cae', '#a8806f'],
    top: '#1c5cb8', horizon: '#86b2dc', cloud: '#d3e0ef', ranges: ['#789fce', '#6489bf', '#5773a8'], ground: '#767180',
    hemiSky: '#b4c8f4', hemiGround: '#a98473', hemi: 1.75, sun: '#ffd9a8', sunPower: 2.35, sunAt: [-42, 46, 32],
    lamps: 0.55, pools: 0.08, glow: 0.3,
  },
  dusk: {
    haze: '#d98a76', works: ['#3d335c', '#554673', '#7a4a60'],
    top: '#27336f', horizon: '#ffa274', cloud: '#ffc3ae', ranges: ['#8a6c9e', '#5a4a80', '#493a63'], ground: '#6f5f78',
    hemiSky: '#a7b2f5', hemiGround: '#a9787a', hemi: 1.65, sun: '#ffa862', sunPower: 2.4, sunAt: [-58, 26, 22],
    lamps: 1.2, pools: 0.35, glow: 0.7,
  },
} as const;

/** What snow changes in each time of day. */
const SNOW: Record<Mood, Partial<(typeof MOODS)[Mood]>> = {
  day: {
    haze: '#dce6f2', top: '#3f6fae', horizon: '#c3d6ea', cloud: '#eef4fb', ranges: ['#dbe8f6', '#b4c8e2', '#93abcb'], ground: '#cdd9ea',
    hemiSky: '#cfe0ff', hemiGround: '#aab6cf', hemi: 1.5, sun: '#fff0dc', sunPower: 1.75,
  } as never,
  dusk: {
    haze: '#c99aae', top: '#222f66', horizon: '#f0a89a', cloud: '#f3cbd2', ranges: ['#b9a2c6', '#8a7aab', '#665c8c'], ground: '#a99fc0',
    hemiSky: '#b0bcff', hemiGround: '#a193b5', hemi: 1.5, sun: '#ffb68a', sunPower: 1.8,
  } as never,
};

export interface Environment {
  sun: THREE.DirectionalLight;
  /** Bakes soft sky reflections for the current time of day. Needs the renderer. */
  reflections(renderer: THREE.WebGLRenderer): void;
  setMood(mood: Mood): void;
}

function skyDome(): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    uniforms: {
      top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, haze: { value: new THREE.Color() },
      sunColour: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) },
    },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 haze; uniform vec3 sunColour; uniform vec3 sunDir; varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 c = mix(horizon, top, pow(h, 0.55));
        // A dusty band low over the yard.
        c = mix(c, haze, (1.0 - smoothstep(0.0, 0.2, h)) * 0.55);
        float towards = max(dot(d, sunDir), 0.0);
        c += sunColour * (pow(towards, 12.0) * 0.14 + smoothstep(0.9987, 0.9992, towards) * 0.8);
        gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(230, 24, 12), material);
  dome.renderOrder = -2;
  return dome;
}

function clouds(rng: () => number, material: THREE.Material): THREE.InstancedMesh {
  const puffs = 9 * 7;
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), material, puffs);
  const matrix = new THREE.Matrix4();
  for (let c = 0; c < 9; c++) {
    const angle = (c / 9) * Math.PI * 2 + rng() * 0.4;
    const height = 38 + rng() * 38;
    const centre = new THREE.Vector3(Math.cos(angle) * 180, height, Math.sin(angle) * 180);
    const side = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
    for (let p = 0; p < 7; p++) {
      const spread = (p - 3) * 5;
      const size = (7.5 - Math.abs(p - 3) * 1.3) * (0.8 + rng() * 0.4);
      const at = centre.clone().addScaledVector(side, spread);
      at.y += size * 0.35;
      matrix.compose(at, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -angle), new THREE.Vector3(size * 0.7, size * 0.62, size));
      mesh.setMatrixAt(c * 7 + p, matrix);
    }
  }
  return mesh;
}

function mountains(rng: () => number, materials: THREE.Material[]): THREE.Group {
  const group = new THREE.Group();
  for (const [index, [radius, base]] of ([[205, 30], [170, 18], [128, 8]] as const).entries()) {
    const material = materials[index]!;
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2 + rng() * 0.3;
      const height = base * (0.7 + rng() * 0.7);
      const peak = new THREE.Mesh(new THREE.ConeGeometry(height * (1.7 + rng()), height, 7), material);
      peak.position.set(Math.cos(angle) * radius, height / 2 - 4, Math.sin(angle) * radius);
      group.add(peak);
    }
  }
  return group;
}

/**
 * Silhouettes of the surrounding works: tanks, silos, chimneys, yard cranes, pylons and container
 * stacks. Flat colours, no buildings, merged into three draw calls, and all far beyond the walls.
 */
function works(rng: () => number, materials: THREE.Material[]): THREE.Group {
  const parts: THREE.BufferGeometry[][] = materials.map(() => []);
  const box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
  const tube = new THREE.CylinderGeometry(1, 1, 1, 14).toNonIndexed();
  const cone = new THREE.ConeGeometry(1, 1, 14).toNonIndexed();
  const dome = new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed();
  const centre = new THREE.Vector3();
  let turn = new THREE.Matrix4();
  const add = (colour: number, shape: THREE.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, lean = 0) => {
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), lean),
      new THREE.Vector3(sx, sy, sz),
    );
    parts[colour]!.push(shape.clone().applyMatrix4(local).applyMatrix4(turn));
  };
  const kinds = [
    // Pair of silos.
    () => {
      for (const x of [-3.6, 3.6]) {
        add(1, tube, x, 8, 0, 3.2, 16, 3.2);
        add(0, cone, x, 17.4, 0, 3.4, 2.8, 3.4);
        add(2, tube, x, 12, 0, 3.3, 0.9, 3.3);
      }
      add(0, box, 0, 14.5, 0, 5, 0.7, 0.7);
    },
    // Chimneys.
    () => {
      for (const [x, tall] of [[-3, 26], [3, 20]] as const) {
        add(0, tube, x, tall / 2, 0, 1.5, tall, 1.5);
        for (const band of [0.97, 0.82]) add(2, tube, x, tall * band, 0, 1.65, 1.2, 1.65);
      }
      add(1, box, 0, 3, 0, 14, 6, 5);
    },
    // Squat storage tanks with pipework.
    () => {
      add(1, tube, -4, 4, 0, 6.5, 8, 6.5);
      add(1, dome, -4, 8, 0, 6.5, 2.6, 6.5);
      add(0, tube, 7, 3, 2, 3.6, 6, 3.6);
      add(0, dome, 7, 6, 2, 3.6, 1.6, 3.6);
      add(0, box, 2, 5, 3, 12, 0.6, 0.6);
      add(2, tube, -4, 6, 0, 6.62, 0.7, 6.62);
    },
    // Yard crane.
    () => {
      add(2, box, 0, 12, 0, 1.4, 24, 1.4);
      add(2, box, 7, 23.4, 0, 19, 1.1, 1.1);
      add(0, box, -4.5, 23, 0, 4, 2.4, 2);
      add(0, box, 13, 18.5, 0, 0.25, 9, 0.25);
      add(0, box, 13, 13.6, 0, 2.2, 1.6, 2.2);
    },
    // Power pylon.
    () => {
      for (const side of [-1, 1]) add(0, box, side * 2.2, 11, 0, 0.45, 23, 0.45, side * 0.18);
      for (const y of [8, 15, 21]) add(0, box, 0, y, 0, 9 - y * 0.25, 0.35, 0.35);
    },
  ];
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2 + rng() * 0.18;
    const radius = 78 + rng() * 26;
    centre.set(Math.cos(angle) * radius, -0.1, Math.sin(angle) * radius);
    turn = new THREE.Matrix4().makeRotationY(-angle - Math.PI / 2).setPosition(centre);
    kinds[i % kinds.length]!();
  }
  // Stacked containers closer in, so the yard seems to carry on.
  for (let i = 0; i < 26; i++) {
    const angle = (i / 26) * Math.PI * 2 + rng() * 0.2;
    const radius = 60 + rng() * 9;
    turn = new THREE.Matrix4().makeRotationY(-angle - Math.PI / 2).setPosition(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    const high = 1 + Math.floor(rng() * 3);
    for (let level = 0; level < high; level++) add((i + level) % 3, box, (rng() - 0.5) * 2, 1.4 + level * 2.9, 0, 8.5, 2.75, 3);
  }
  const group = new THREE.Group();
  parts.forEach((list, i) => {
    for (const geometry of list) geometry.deleteAttribute('uv');
    const merged = mergeGeometries(list);
    if (merged) group.add(new THREE.Mesh(merged, materials[i]));
  });
  return group;
}

/** Rippled sand with paved roads through the tunnels and worn stone round the temple. */
function sandTexture(size: number, pads: MapDefinition['jumpPads'], marks: MapDefinition['marks']): THREE.CanvasTexture {
  const pixels = 4096;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = pixels;
  const g = canvas.getContext('2d')!;
  const rng = createRng(17);
  const m = pixels / size;
  const at = (metres: number) => (metres + size / 2) * m;
  g.fillStyle = '#d9a763';
  g.fillRect(0, 0, pixels, pixels);
  // Soft drifts of lighter and darker sand.
  for (let i = 0; i < 260; i++) {
    g.fillStyle = rng() < 0.5 ? 'rgba(244, 204, 138, 0.16)' : 'rgba(168, 110, 58, 0.1)';
    g.beginPath();
    g.ellipse(rng() * pixels, rng() * pixels, (1 + rng() * 6) * m, (0.4 + rng() * 2) * m, 0.35 + rng() * 0.3, 0, Math.PI * 2);
    g.fill();
  }
  // Wind ripples: short curved strokes, a light edge beside a dark one.
  for (let i = 0; i < 900; i++) {
    const x = rng() * pixels;
    const y = rng() * pixels;
    const long = (0.8 + rng() * 2.4) * m;
    for (const [colour, lift] of [['rgba(150, 96, 48, 0.2)', 0], ['rgba(255, 226, 168, 0.28)', 0.09 * m]] as const) {
      g.strokeStyle = colour;
      g.lineWidth = 0.08 * m;
      g.beginPath();
      g.moveTo(x, y + lift);
      g.quadraticCurveTo(x + long / 2, y - 0.35 * m + lift, x + long, y + lift + 0.1 * m);
      g.stroke();
    }
  }
  // Flagstones: the roads through the tunnels, round the temple's foot and through the village.
  const paving = (x: number, z: number, w: number, d: number) => {
    for (let px = x; px < x + w - 0.3; px += 1.4) {
      for (let pz = z; pz < z + d - 0.3; pz += 1.4) {
        if (rng() < 0.08) continue;
        g.fillStyle = ['#bd8a56', '#c79560', '#b07e4e'][Math.floor(rng() * 3)]!;
        g.beginPath();
        g.roundRect(at(px + 0.06 + rng() * 0.08), at(pz + 0.06 + rng() * 0.08), (Math.min(1.4, x + w - px) - 0.16) * m, (Math.min(1.4, z + d - pz) - 0.16) * m, 0.18 * m);
        g.fill();
      }
    }
  };
  // Each stretch as x, z, width, depth, laid again half a turn round.
  for (const [x, z, w, d] of [[-2.2, 2.2, 4.4, 17], [2.2, -2.2, 17, 4.4], [-5.6, -36, 4.2, 14], [21, -37, 4.4, 24], [-28, -22, 5, 8], [-23, -27, 9, 3]] as const) {
    paving(x, z, w, d);
    paving(-x - w, -z - d, w, d);
  }
  paving(-2.2, -2.2, 4.4, 4.4);
  // Two small oases: dark wet sand, then clear water with a few bright ripples.
  for (const s of [1, -1]) {
    const x = at(s * 13);
    const z = at(s * 19.5);
    for (const [grow, colour] of [[1.35, '#8fa15a'], [1.15, '#b48a58'], [1, '#1f9fb0'], [0.62, '#37c0cb']] as const) {
      g.fillStyle = colour;
      g.beginPath();
      g.ellipse(x, z, 3.1 * grow * m, 2.2 * grow * m, 0.5 * s, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = 'rgba(220, 255, 255, 0.55)';
    g.lineWidth = 0.1 * m;
    for (const [dx, dz, w] of [[-1.2, -0.4, 1.1], [0.2, 0.5, 1.5], [0.7, -0.8, 0.7]] as const) {
      g.beginPath();
      g.moveTo(x + dx * m, z + dz * m);
      g.quadraticCurveTo(x + (dx + w / 2) * m, z + (dz - 0.18) * m, x + (dx + w) * m, z + dz * m);
      g.stroke();
    }
  }
  // Painted letters by each tower.
  g.font = `800 ${3.4 * m}px sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(120, 62, 30, 0.5)';
  for (const mark of marks) {
    g.font = `800 ${(mark.size ?? 3.4) * m}px sans-serif`;
    g.fillText(mark.text, at(mark.x), at(mark.z));
  }
  // Stone surrounds for the jump pads.
  g.fillStyle = '#8c5a36';
  for (const pad of pads) g.fillRect(at(pad.min.x - 0.7), at(pad.min.z - 0.7), (pad.max.x - pad.min.x + 1.4) * m, (pad.max.z - pad.min.z + 1.4) * m);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Beyond the walls: dunes, flat-topped rock towers, pyramids and broken columns. */
function ruins(rng: () => number, materials: THREE.Material[]): THREE.Group {
  const parts: THREE.BufferGeometry[][] = materials.map(() => []);
  const add = (colour: number, shape: THREE.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, turn = 0) => {
    const copy = shape.index ? shape.toNonIndexed() : shape.clone();
    copy.deleteAttribute('uv');
    copy.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), new THREE.Vector3(sx, sy, sz)));
    parts[colour]!.push(copy);
  };
  const dome = new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const pyramid = new THREE.ConeGeometry(1, 1, 4);
  const column = new THREE.CylinderGeometry(1, 1, 1, 10);
  const mesa = new THREE.CylinderGeometry(0.72, 1, 1, 7);
  const box = new THREE.BoxGeometry(1, 1, 1);
  // Rolling dunes close by.
  for (let i = 0; i < 34; i++) {
    const angle = (i / 34) * Math.PI * 2 + rng() * 0.15;
    const radius = 64 + rng() * 30;
    add(i % 2, dome, Math.cos(angle) * radius, -0.3, Math.sin(angle) * radius, 12 + rng() * 10, 2 + rng() * 4, 8 + rng() * 6, -angle + rng());
  }
  // Three pyramids to the north, as a landmark to steer by.
  for (const [angle, radius, tall] of [[-1.75, 112, 46], [-1.3, 132, 34], [-2.2, 140, 28]] as const) {
    add(2, pyramid, Math.cos(angle) * radius, tall / 2 - 1, Math.sin(angle) * radius, tall * 0.95, tall, tall * 0.95, Math.PI / 4);
  }
  // Rock towers everywhere else.
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2 + 0.5 + rng() * 0.3;
    if (angle > 3.6 && angle < 5.5) continue;
    const radius = 100 + rng() * 40;
    const tall = 12 + rng() * 20;
    add(2, mesa, Math.cos(angle) * radius, tall / 2 - 1, Math.sin(angle) * radius, 6 + rng() * 8, tall, 6 + rng() * 8, rng() * 3);
    add(1, mesa, Math.cos(angle) * radius, tall * 0.62, Math.sin(angle) * radius, 5.4 + rng() * 5, tall * 0.1, 5.4 + rng() * 5, rng() * 3);
  }
  // Broken colonnades.
  for (let c = 0; c < 5; c++) {
    const angle = c * 1.35 + 0.9;
    const x = Math.cos(angle) * 56;
    const z = Math.sin(angle) * 56;
    for (let i = 0; i < 5; i++) {
      const tall = 3 + rng() * 7;
      const along = (i - 2) * 4;
      add(1, column, x - Math.sin(angle) * along, tall / 2, z + Math.cos(angle) * along, 0.9, tall, 0.9);
      add(2, box, x - Math.sin(angle) * along, tall + 0.3, z + Math.cos(angle) * along, 2.4, 0.6, 2.4, -angle);
    }
  }
  const group = new THREE.Group();
  parts.forEach((list, i) => {
    const merged = mergeGeometries(list);
    if (merged) group.add(new THREE.Mesh(merged, materials[i]));
  });
  return group;
}

/** A ring of snow-laden pines beyond the walls. */
function pines(rng: () => number): THREE.Group {
  const trees = 150;
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.5, 2, 6), new THREE.MeshStandardMaterial({ color: '#4a3a34', roughness: 1 }), trees);
  const green = new THREE.InstancedMesh(new THREE.ConeGeometry(2.4, 4, 8), new THREE.MeshStandardMaterial({ color: '#2c5a58', roughness: 1, flatShading: true }), trees * 3);
  const caps = new THREE.InstancedMesh(new THREE.ConeGeometry(1.25, 1.7, 8), new THREE.MeshStandardMaterial({ color: '#e8f1fb', roughness: 0.9, flatShading: true }), trees * 3);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < trees; i++) {
    const angle = (i / trees) * Math.PI * 2 + rng() * 0.12;
    const radius = 60 + rng() * 45;
    const size = 0.8 + rng() * 0.9;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    trunks.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(x, size, z));
    for (let tier = 0; tier < 3; tier++) {
      const wide = size * (1 - tier * 0.22);
      const y = size * (3.2 + tier * 2.1);
      green.setMatrixAt(i * 3 + tier, matrix.makeScale(wide, size, wide).setPosition(x, y, z));
      // The snow sits on the upper part of each tier.
      caps.setMatrixAt(i * 3 + tier, matrix.makeScale(wide, size, wide).setPosition(x, y + size * 1.17, z));
    }
  }
  return new THREE.Group().add(trunks, green, caps);
}

/** Flakes drifting down over the whole yard. */
function snowfall(rng: () => number): THREE.Points {
  const flakes = 1400;
  const height = 26;
  const at = new Float32Array(flakes * 3);
  for (let i = 0; i < flakes; i++) at.set([(rng() - 0.5) * 88, rng() * height, (rng() - 0.5) * 88], i * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ color: '#ffffff', size: 0.11, transparent: true, opacity: 0.85, depthWrite: false }));
  points.frustumCulled = false;
  // Moves itself as it is drawn: down, swaying, and round to the top again.
  let before = performance.now();
  points.onBeforeRender = () => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - before) / 1000);
    before = now;
    const position = geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < flakes; i++) {
      let y = position.getY(i) - dt * (1.1 + (i % 7) * 0.09);
      if (y < 0) y += height;
      position.setXY(i, position.getX(i) + Math.sin(now / 900 + i) * dt * 0.35, y);
    }
    position.needsUpdate = true;
  };
  return points;
}

/** Concrete slabs with worn painted guide lines, drawn once into a texture. */
function groundTexture(size: number, { jumpPads: pads, marks, stripes: strips, theme }: MapDefinition): THREE.CanvasTexture {
  if (theme === 'desert') return sandTexture(size, pads, marks);
  const snow = theme === 'snow';
  const pixels = 4096;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = pixels;
  const g = canvas.getContext('2d')!;
  const rng = createRng(11);
  const m = pixels / size;
  const at = (metres: number) => (metres + size / 2) * m;
  const shades = snow ? ['#d3deec', '#cfdaea', '#d8e2ef'] : ['#877870', '#83746c', '#8b7c74'];
  for (let x = -size / 2; x < size / 2; x += 5) {
    for (let z = -size / 2; z < size / 2; z += 5) {
      g.fillStyle = shades[Math.floor(rng() * shades.length)]!;
      g.fillRect(at(x), at(z), 5 * m + 1, 5 * m + 1);
    }
  }
  // Bevelled joints: a dark groove with a light edge beside it makes each slab read as raised.
  for (const [colour, width, offset] of snow
    ? ([['rgba(96, 122, 160, 0.2)', 0.08, 0], ['rgba(255, 255, 255, 0.35)', 0.06, 0.09]] as const)
    : ([['rgba(48, 38, 44, 0.55)', 0.1, 0], ['rgba(255, 232, 214, 0.28)', 0.06, 0.09]] as const)) {
    g.strokeStyle = colour;
    g.lineWidth = width * m;
    for (let v = -size / 2; v <= size / 2; v += 5) {
      g.beginPath();
      g.moveTo(at(v + offset), 0);
      g.lineTo(at(v + offset), pixels);
      g.moveTo(0, at(v + offset));
      g.lineTo(pixels, at(v + offset));
      g.stroke();
    }
  }
  // Hazard stripes around the jump pads and across the warehouse doors.
  const stripes = (x: number, z: number, w: number, d: number) => {
    g.save();
    g.beginPath();
    g.rect(at(x), at(z), w * m, d * m);
    g.clip();
    g.fillStyle = '#f2b32a';
    g.fillRect(at(x), at(z), w * m, d * m);
    g.strokeStyle = '#3d3940';
    g.lineWidth = 0.3 * m;
    for (let k = -d; k < w + d; k += 0.75) {
      g.beginPath();
      g.moveTo(at(x + k), at(z));
      g.lineTo(at(x + k - d), at(z + d));
      g.stroke();
    }
    g.restore();
  };
  for (const pad of pads) {
    const x = pad.min.x - 0.7;
    const z = pad.min.z - 0.7;
    const span = pad.max.x - pad.min.x + 1.4;
    stripes(x, z, span, 0.45);
    stripes(x, z + span - 0.45, span, 0.45);
    stripes(x, z + 0.45, 0.45, span - 0.9);
    stripes(x + span - 0.45, z + 0.45, 0.45, span - 0.9);
  }
  for (const [x, z, w, d] of strips) stripes(x, z, w, d);
  // Large site letters beside each warehouse.
  g.font = `800 ${3.4 * m}px sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = snow ? 'rgba(58, 86, 128, 0.5)' : 'rgba(232, 228, 220, 0.42)';
  for (const mark of marks) {
    g.font = `800 ${(mark.size ?? 3.4) * m}px sans-serif`;
    g.fillText(mark.text, at(mark.x), at(mark.z));
  }
  // A darker working plate around the crane; in snow, a patch trodden to slush in the middle.
  g.fillStyle = snow ? 'rgba(86, 104, 138, 0.18)' : 'rgba(58, 46, 66, 0.22)';
  if (snow) {
    g.beginPath();
    g.ellipse(at(0), at(0), 20 * m, 12 * m, 0, 0, Math.PI * 2);
    g.fill();
  } else g.fillRect(at(-14), at(-23), 28 * m, 44 * m);
  // Light wear so large areas are not perfectly flat.
  for (let i = 0; i < 24; i++) {
    g.fillStyle = rng() < 0.5 ? (snow ? 'rgba(80, 108, 150, 0.1)' : 'rgba(70, 58, 60, 0.07)') : snow ? 'rgba(255, 255, 255, 0.35)' : 'rgba(255, 240, 225, 0.07)';
    g.beginPath();
    g.ellipse(rng() * pixels, rng() * pixels, (0.3 + rng() * 1.6) * m, (0.2 + rng()) * m, rng() * 3, 0, Math.PI * 2);
    g.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function glowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  const gradient = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255, 238, 200, 0.85)');
  gradient.addColorStop(0.35, 'rgba(255, 190, 100, 0.3)');
  gradient.addColorStop(1, 'rgba(255, 170, 80, 0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

/** Soft square used for the fake contact shadows under objects. */
export function contactTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  // Draw the square off-canvas and keep only its blurred shadow.
  g.shadowColor = 'rgba(0, 0, 0, 1)';
  g.shadowBlur = 20;
  g.shadowOffsetX = 256;
  g.fillRect(22 - 256, 22, 84, 84);
  return new THREE.CanvasTexture(canvas);
}

/** Darkening where objects meet the ground: a cheap stand-in for ambient occlusion. */
function contactShadows(map: MapDefinition): THREE.InstancedMesh {
  const standing = map.solids.filter((s) => s.min.y === 0 && !['wall', 'boundary', 'rail', 'ground'].includes(s.kind));
  const material = new THREE.MeshBasicMaterial({
    map: contactTexture(), color: '#241a33', transparent: true, opacity: 0.42, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1,
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, standing.length);
  const matrix = new THREE.Matrix4();
  standing.forEach((s, i) => {
    matrix.makeScale((s.max.x - s.min.x) * 1.5 + 0.5, 1, (s.max.z - s.min.z) * 1.5 + 0.5);
    matrix.setPosition((s.min.x + s.max.x) / 2, 0.012 + (i % 7) * 0.0004, (s.min.z + s.max.z) / 2);
    mesh.setMatrixAt(i, matrix);
  });
  return mesh;
}

/** Adds everything around the models, and returns controls for the time of day. */
/** What the desert changes in each time of day. */
const DESERT: Record<Mood, Partial<(typeof MOODS)[Mood]>> = {
  day: {
    haze: '#ecdcc4', top: '#1668c8', horizon: '#a9d6f2', cloud: '#f4f8ff', ranges: ['#d9b9a0', '#c0907a', '#9c6c66'], ground: '#cf9f66',
    hemiSky: '#a8bcff', hemiGround: '#a87a66', hemi: 1.75, sun: '#fff1d6', sunPower: 2.15, sunAt: [-34, 52, 26],
  } as never,
  dusk: {
    haze: '#ef8f5c', top: '#2a2763', horizon: '#ff9d54', cloud: '#ffbe94', ranges: ['#b9706a', '#84486a', '#5c3560'], ground: '#a86a55',
    hemiSky: '#b4a8ee', hemiGround: '#b0705a', hemi: 1.55, sun: '#ff9548', sunPower: 2.4,
  } as never,
};

/** `into` holds everything added, so a whole map can be shown or hidden together. */
export function addEnvironment(scene: THREE.Scene, map: MapDefinition, mood: Mood = 'day', into: THREE.Object3D = scene): Environment {
  const snow = map.theme === 'snow';
  const desert = map.theme === 'desert';
  const rng = createRng(5);
  const background = new THREE.Color();
  const fog = new THREE.Fog(background, snow ? 70 : 95, snow ? 230 : 260);

  const flat = () => new THREE.MeshBasicMaterial({ fog: false, toneMapped: false });
  const sky = skyDome();
  const cloudMaterial = flat();
  const rangeMaterials = [flat(), flat(), flat()];
  // The works are a little hazed by fog-free flat colour, one material per tone.
  const worksMaterials = [flat(), flat(), flat()];
  into.add(sky, clouds(rng, cloudMaterial), mountains(rng, rangeMaterials), snow ? pines(createRng(23)) : desert ? ruins(createRng(23), worksMaterials) : works(createRng(23), worksMaterials));
  if (snow) into.add(snowfall(createRng(41)));

  const ground = map.solids.find((s) => s.kind === 'ground')!;
  const size = ground.max.x - ground.min.x - 2;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshStandardMaterial({ map: groundTexture(size, map), roughness: 0.96 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const outsideMaterial = new THREE.MeshStandardMaterial({ roughness: 1 });
  const outside = new THREE.Mesh(new THREE.CircleGeometry(220, 40), outsideMaterial);
  outside.rotation.x = -Math.PI / 2;
  outside.position.y = -0.05;
  into.add(floor, outside, contactShadows(map), festive(map));

  // Warm halos around the floodlights.
  const halo = glowTexture();
  const glow = new THREE.SpriteMaterial({ map: halo, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  for (const prop of map.props) {
    if (prop.model !== 'hw_floodlight') continue;
    const sprite = new THREE.Sprite(glow);
    sprite.position.set(prop.position.x, 10.2, prop.position.z);
    sprite.scale.setScalar(6);
    into.add(sprite);
  }

  // Pools of lamp light on the ground: under every lamp, plus every wall lamp.
  const poolMaterial = new THREE.MeshBasicMaterial({
    map: halo, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2,
  });
  const pools = [
    ...map.lights.map((l) => ({ x: l.position.x, z: l.position.z, size: l.range * 0.75 })),
    ...map.props.filter((p) => p.model === 'hw_dune_brazier').map((p) => ({ x: p.position.x, z: p.position.z, size: 7 })),
    ...map.props.filter((p) => p.model === 'hw_floodlight').map((p) => ({ x: p.position.x * 0.9, z: p.position.z * 0.9, size: 15 })),
    ...map.props.filter((p) => p.model === 'hw_wall_lamp').map((p) => ({
      x: p.position.x - Math.sign(p.position.x) * (Math.abs(p.position.x) >= 40 ? 2 : 0),
      z: p.position.z - Math.sign(p.position.z) * (Math.abs(p.position.z) >= 40 ? 2 : 0),
      size: 7,
    })),
  ];
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  for (const pool of pools) {
    const mesh = new THREE.Mesh(plane, poolMaterial);
    mesh.position.set(pool.x, 0.03, pool.z);
    mesh.scale.set(pool.size, 1, pool.size);
    into.add(mesh);
  }

  const lamps = map.lights.map((l) => {
    const light = new THREE.PointLight(l.color, 0, l.range, 1.6);
    light.position.copy(l.position);
    into.add(light);
    return { light, power: l.intensity };
  });

  // Warm low sun with cool, violet-tinted shade, as in the references.
  const hemi = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const extent = sun.shadow.camera;
  extent.left = extent.bottom = -62;
  extent.right = extent.top = 62;
  extent.far = 170;
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.035;
  into.add(hemi, sun);

  const setMood = (name: Mood) => {
    const theme = snow ? SNOW[name] : desert ? DESERT[name] : {};
    const m = { ...MOODS[name], ...theme } as (typeof MOODS)[Mood];
    // A map still being built, out of sight, must not repaint the sky of the one in use.
    if (into.visible) {
      scene.background = background;
      scene.fog = fog;
    }
    background.set(m.horizon);
    fog.color.set(m.horizon);
    sky.material.uniforms.top!.value.set(m.top);
    sky.material.uniforms.horizon!.value.set(m.horizon);
    cloudMaterial.color.set(m.cloud);
    // In the desert the distant scenery is sandstone, not the hazy blue works.
    const stone = name === 'day' ? ['#d79a62', '#e9b478', '#b9744c'] : ['#8a4a5c', '#b0605c', '#6a3858'];
    worksMaterials.forEach((material, i) => material.color.set(desert ? stone[i]! : m.works[i]!));
    sky.material.uniforms.haze!.value.set(m.haze);
    sky.material.uniforms.sunColour!.value.set(m.sun);
    sky.material.uniforms.sunDir!.value.set(...(m.sunAt as unknown as [number, number, number])).normalize();
    rangeMaterials.forEach((material, i) => material.color.set(m.ranges[i]!));
    outsideMaterial.color.set(m.ground);
    hemi.color.set(m.hemiSky);
    hemi.groundColor.set(m.hemiGround);
    hemi.intensity = m.hemi;
    sun.color.set(m.sun);
    sun.intensity = m.sunPower;
    sun.position.set(...(m.sunAt as unknown as [number, number, number]));
    for (const { light, power } of lamps) light.intensity = power * m.lamps;
    poolMaterial.color.set('#ffb35c').multiplyScalar(m.pools);
    glow.opacity = m.glow;
  };
  setMood(mood);

  // A tiny sky-and-ground scene, filtered into an environment map: the soft gradient light on the helmet renders.
  let target: THREE.WebGLRenderTarget | null = null;
  const reflections = (renderer: THREE.WebGLRenderer) => {
    const probe = new THREE.Scene();
    const dome = skyDome();
    dome.material.uniforms.top!.value.copy(sky.material.uniforms.top!.value);
    dome.material.uniforms.horizon!.value.copy(sky.material.uniforms.horizon!.value);
    dome.material.uniforms.haze!.value.copy(sky.material.uniforms.haze!.value);
    dome.scale.setScalar(0.1);
    const floorLight = new THREE.Mesh(
      new THREE.CircleGeometry(20, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: hemi.groundColor }),
    );
    floorLight.position.y = -2;
    const softbox = new THREE.Mesh(new THREE.SphereGeometry(3, 16, 8), new THREE.MeshBasicMaterial({ color: sun.color.clone().multiplyScalar(5) }));
    softbox.position.copy(sun.position).setLength(15);
    probe.add(dome, floorLight, softbox);
    const generator = new THREE.PMREMGenerator(renderer);
    target?.dispose();
    target = generator.fromScene(probe, 0.04, 0.1, 100);
    scene.environment = target.texture;
    scene.environmentIntensity = 0.45;
    generator.dispose();
    for (const mesh of [dome, floorLight, softbox]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
  };
  return { sun, setMood, reflections };
}

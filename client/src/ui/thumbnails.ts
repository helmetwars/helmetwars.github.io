import { GRENADES, type GrenadeKind, type HelmetId, type ToolId, type WeaponId } from '@helmet-wars/shared';
import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { WEAPON_MODELS, loadModel, type Paint } from '../game/player/helmet';
import { buildLauncher } from '../game/weapons/launcher';
import BAKED from '../data/thumbs.json';
import { thumbKey } from './thumbKey';

/** The RPG pictures use the launcher built in code, not a borrowed gun model. */
const launcherOf = (weapon: string): THREE.Group | null =>
  weapon === 'rocket' || weapon === 'cluster' ? buildLauncher(weapon, 1.1) : null;

/** Small pictures for the menus, rendered once from the game's own models. */
export interface Look {
  helmet?: HelmetId;
  weapon?: WeaponId;
  /** A helmet posed with this weapon, its colours in `gunPaint`. */
  holding?: WeaponId;
  gunPaint?: Paint;
  grenade?: GrenadeKind;
  /** A melee tool's shape. */
  tool?: ToolId;
  /** Repaint: library material name to colour. */
  paint?: Paint;
  /** Which way a helmet faces, radians; positive turns toward the right. */
  turn?: number;
}

const SIZE = 384;
/** The pictures in public/thumbs, made by `npm run thumbs`. */
const baked = new Set<string>(BAKED);
const bakedUrl = (key: string) => `${import.meta.env.BASE_URL}thumbs/${key}.png`;
/** False once this browser has refused a 3D context. */
let canRender = true;
const cache = new Map<string, Promise<string>>();
let renderer: THREE.WebGLRenderer | null = null;
/** One picture at a time through the one renderer. */
let queue: Promise<unknown> = Promise.resolve();

/** Renders one picture now. `height` is the height in pixels of a square one. */
export async function draw(look: Look, height = SIZE): Promise<string> {
  // Weapons are pictured without the gloves, side on.
  const model = look.tool
    ? await loadModel(`hw_tool_${look.tool}_icon`, undefined, look.paint ?? { HW_PaintTint: '#ff7924' })
    : look.weapon
    ? (launcherOf(look.weapon) ?? (await loadModel(`${WEAPON_MODELS[look.weapon]}_icon`, undefined, look.paint ?? { HW_PaintTint: '#ff7924' })))
    : look.grenade
      ? await loadModel(GRENADES[look.grenade].model, undefined, look.paint)
      : await loadModel(`hw_char_${look.helmet ?? 'striker'}`, undefined, look.paint);
  const holder = new THREE.Group().add(model);
  if (look.holding) {
    const gun = launcherOf(look.holding) ?? (await loadModel(WEAPON_MODELS[look.holding], '#ff7924', look.gunPaint));
    const side = (look.turn ?? -0.42) > 0 ? -1 : 1;
    gun.position.set(0.2 * side, -0.52, 0.84);
    gun.rotation.set(0.06, 0.82 * side, 0);
    gun.scale.setScalar(1.12);
    holder.add(gun);
  }
  if (!renderer) {
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch (error) {
      canRender = false;
      throw error;
    }
    renderer.toneMapping = THREE.NeutralToneMapping;
  }
  // Weapons are long, so their pictures are wide.
  const aspect = look.weapon ? 1.9 : 1;
  renderer.setSize(height * (look.weapon ? 1.4 : 1), (height * (look.weapon ? 1.4 : 1)) / aspect, false);
  const scene = new THREE.Scene();
  const key = new THREE.DirectionalLight('#fff0da', 2.6);
  key.position.set(-2, 3, 3);
  const rim = new THREE.DirectionalLight('#9cc6ff', 2.2);
  rim.position.set(3, 1, -2);
  holder.rotation.set(look.weapon ? 0.16 : 0, look.weapon ? 1.25 : look.tool ? 1.3 : (look.turn ?? -0.42), look.grenade ? -0.3 : look.tool ? -0.75 : 0);
  scene.add(new THREE.HemisphereLight('#e4ecff', '#8a6a60', 1.7), key, rim, holder);
  // Frame the model tightly from slightly above.
  const box = new THREE.Box3().setFromObject(holder, true);
  const centre = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const camera = new THREE.PerspectiveCamera(24, aspect, 0.05, 60);
  const reach = (Math.max(size.x / aspect, size.y) * 0.54) / Math.tan((camera.fov * Math.PI) / 360) + size.z / 2;
  camera.position.set(centre.x, centre.y + reach * 0.16, centre.z + reach);
  camera.lookAt(centre);
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL();
}

function thumbnail(look: Look): Promise<string> {
  const key = JSON.stringify(look);
  let picture = cache.get(key);
  if (!picture) {
    const next = queue.then(() => draw(look));
    queue = next.catch(() => {});
    cache.set(key, (picture = next));
    picture.catch(() => cache.delete(key));
  }
  return picture;
}

/** The nearest ready-made picture: the same item without repaint, pose or held weapon. */
function plainPicture({ paint: _paint, gunPaint: _gun, turn: _turn, holding: _held, ...item }: Look): string {
  const key = thumbKey(item);
  return baked.has(key) ? bakedUrl(key) : '';
}

/** The picture's address: ready-made if there is one, otherwise drawn here. Empty until then. */
export function useThumbnail(look: Look): string {
  const [drawn, setDrawn] = useState({ key: '', url: '' });
  const key = JSON.stringify(look);
  const ready = thumbKey(look);
  const file = baked.has(ready) ? bakedUrl(ready) : '';
  useEffect(() => {
    if (file) return;
    let live = true;
    const wanted = JSON.parse(key) as Look;
    const fallBack = () => live && setDrawn({ key, url: plainPicture(wanted) });
    if (!canRender) fallBack();
    else
      thumbnail(wanted).then(
        (url) => live && setDrawn({ key, url }),
        (error) => {
          console.warn('Could not draw a menu picture:', error);
          fallBack();
        },
      );
    return () => {
      live = false;
    };
  }, [key, file]);
  return file || (drawn.key === key ? drawn.url : '');
}

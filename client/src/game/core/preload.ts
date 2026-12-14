import * as THREE from 'three';
import files from 'virtual:game-files';

type File = (typeof files)[number];

/** Helmet characters the menu shows beside yours, and the airdrop one. */
const ALWAYS = ['astro', 'phantom', 'overlord'];

/** Other people's helmets are large, and most are not needed until someone wears one. */
function neededNow(file: File, helmet: string): boolean {
  const character = /hw_char_([a-z]+)\.glb$/.exec(file.path)?.[1];
  return !character || character === helmet || ALWAYS.includes(character);
}

async function fetchAll(list: File[], width: number, done: (file: File) => void): Promise<void> {
  const waiting = [...list];
  const base = import.meta.env.BASE_URL;
  const worker = async () => {
    for (let file = waiting.shift(); file; file = waiting.shift()) {
      const url = `${base}${file.path}`;
      // A dropped connection is common on weak Wi-Fi: try a few times, waiting longer each time.
      for (let attempt = 1; ; attempt++) {
        try {
          if (file.path.endsWith('.glb')) await new THREE.FileLoader().setResponseType('arraybuffer').loadAsync(url);
          else await fetch(url).then((r) => r.blob());
          break;
        } catch (error) {
          if (attempt === 4) {
            // Whatever needs it asks again later, and says so if it still fails.
            console.warn(`Could not preload ${file.path}:`, error);
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, attempt * 700));
        }
      }
      done(file);
    }
  };
  await Promise.all(Array.from({ length: width }, worker));
}

/**
 * Fetches what the menu and your first match need before the menu appears. The loaders read the same
 * files back from memory.
 */
export async function preloadFiles(helmet: string, progress: (share: number) => void): Promise<void> {
  THREE.Cache.enabled = true;
  const list = files.filter((f) => neededNow(f, helmet));
  const total = list.reduce((sum, f) => sum + f.bytes, 0);
  let done = 0;
  // Many small files, so fetch plenty side by side; all at once would stall slow connections.
  await fetchAll(list, 16, (file) => {
    done += file.bytes;
    progress(total ? done / total : 1);
  });
}

/** The rest, quietly, once the menu is up. */
export const preloadRest = (helmet: string): Promise<void> => fetchAll(files.filter((f) => !neededNow(f, helmet)), 3, () => {});

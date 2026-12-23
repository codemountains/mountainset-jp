// Adapted from Powdercrawl (Apache-2.0). Shared tile transport and offline replay.
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { download, tileUrl } from './tiles.ts';
import { PNG } from 'pngjs';
import { elevation, project } from './geo.ts';

export type DemPoint = { mountain_id: string; longitude: number; latitude: number };
export type DemSample = DemPoint & { elevation_m: number | null };

function decode(bytes: Buffer, file: string) {
  // Check IHDR dimensions before pngjs allocates the image and verifies the chunk CRCs.
  if (bytes.length < 24 || bytes.readUInt32BE(16) !== 256 || bytes.readUInt32BE(20) !== 256)
    throw Error(`Invalid DEM tile size: ${file}`);
  try {
    return PNG.sync.read(bytes);
  } catch (cause) {
    throw Error(`Corrupt DEM tile: ${file}`, { cause });
  }
}

async function loadTile(tile: string, path: string, offline: boolean) {
  const missing = path + '.404';
  if (existsSync(missing)) {
    if (existsSync(path) || (await readFile(missing)).length) throw Error(`Invalid DEM cache: ${path}`);
    return null;
  }
  if (existsSync(path)) return decode(await readFile(path), path);

  if (offline) throw Error('Missing DEM tile: ' + path);
  const bytes = await download(tileUrl('gsi-dem10b', tile), true);
  if (!bytes) {
    await writeFile(missing, '');
    return null;
  }
  const image = decode(bytes, path);
  await writeFile(path + '.partial', bytes);
  await rename(path + '.partial', path);
  return image;
}

export async function sampleDem(points: DemPoint[], directory: string, offline = false): Promise<DemSample[]> {
  const tiles = new Map<string, number[]>();
  for (const [index, point] of points.entries()) {
    const tile = project([point.longitude, point.latitude], 14).map(Math.floor).join('/');
    const group = tiles.get(tile);
    if (group) group.push(index);
    else tiles.set(tile, [index]);
  }
  if (!offline) await mkdir(directory, { recursive: true });
  // Process one image at a time, even for a nationwide refresh.
  const samples: DemSample[] = [];
  for (const [tile, indices] of tiles) {
    const file = `14-${tile.replace('/', '-')}.png`;
    const image = await loadTile(tile, join(directory, file), offline);
    for (const i of indices) {
      const { mountain_id, longitude, latitude } = points[i];
      samples[i] = { mountain_id, longitude, latitude, elevation_m: elevation([longitude, latitude], image) };
    }
  }
  return samples;
}

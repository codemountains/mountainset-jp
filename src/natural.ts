import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { download, tileUrl } from './tiles.ts';
import { stringify } from 'csv-stringify/sync';
import * as z from 'zod';
import { project } from './geo.ts';

const columns = ['x', 'y', 'lon', 'lat', 'name', 'kana', 'Aname', 'Akana', 'gaijiFlg'];

type Tile = [number, number];
type NaturalRow = [number, number, number, number, string, string, string, string, string];

// One x followed by all surveyed y values on each line.
function inventory(text: string): Tile[] {
  const tiles = new Map<string, Tile>();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parts = line.trim().split(/\s+/);
    if (parts.length < 2 || parts.some((v) => !/^\d+$/.test(v) || Number(v) >= 2 ** 15))
      throw Error(`Invalid z15 tile list: ${line}`);
    const [x, ...ys] = parts.map(Number);
    for (const y of ys) tiles.set(`${x}/${y}`, [x, y]);
  }
  if (!tiles.size) throw Error('Empty z15 tile list');
  return [...tiles.values()].sort(([x, y], [a, b]) => x - a || y - b);
}

const collection = z.object({
  type: z.literal('FeatureCollection'),
  features: z.array(
    z.object({
      type: z.literal('Feature'),
      properties: z.looseObject({ type: z.string() }),
      geometry: z.unknown(),
    }),
  ),
});
const label = z.string().regex(/\S/);
const mountain = z.object({
  geometry: z.object({
    type: z.literal('Point'),
    coordinates: z.tuple([z.number().min(122).max(154), z.number().min(20).max(46)]),
  }),
  properties: z.object({
    class: z.literal('NNFPt'),
    name: label,
    kana: label,
    Aname: z.string(),
    Akana: z.string(),
    gaijiFlg: label,
  }),
});

function extract(bytes: Buffer, x: number, y: number) {
  const doc = collection.parse(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
  const points = new Map<string, NaturalRow>();
  for (const feature of doc.features) {
    if (feature.properties.type !== '山') continue;
    const { geometry, properties: p } = mountain.parse(feature);
    const [tx, ty] = project(geometry.coordinates, 15).map(Math.floor);
    if (tx !== x || ty !== y) throw Error(`Point outside tile: ${p.name}`);
    const [lon, lat] = geometry.coordinates;
    const row: NaturalRow = [x, y, lon, lat, p.name, p.kana, p.Aname, p.Akana, p.gaijiFlg];
    const id = `${lon},${lat}`;
    const existing = points.get(id);
    if (existing && existing.some((v, i) => v !== row[i])) throw Error(`Conflicting natural names at ${id}`);
    points.set(id, row);
  }
  if (!points.size) throw Error('No mountains in surveyed tile');
  return [...points.values()].sort((a, b) => a[2] - b[2] || a[3] - b[3]);
}

export async function survey(inventoryPath: string, cacheDir: string, offline: boolean): Promise<string> {
  const tiles = inventory(await readFile(inventoryPath, 'utf8'));
  if (!offline) await mkdir(cacheDir, { recursive: true });
  const rows: NaturalRow[] = [];
  for (const [x, y] of tiles) {
    const file = join(cacheDir, `${x}-${y}.geojson`);
    try {
      const fetchTile = !offline && !existsSync(file);
      const bytes = fetchTile ? await download(tileUrl('gsi-natural', x + '/' + y)) : await readFile(file);
      rows.push(...extract(bytes, x, y));
      if (fetchTile) {
        await writeFile(file + '.partial', bytes);
        await rename(file + '.partial', file);
      }
    } catch (cause) {
      throw Error(`Cannot survey ${file}`, { cause });
    }
  }
  return stringify(rows, { header: true, columns });
}

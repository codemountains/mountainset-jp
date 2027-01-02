import { createReadStream, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { booleanPointInPolygon } from '@turf/boolean-point-in-polygon';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import KDBush from 'kdbush';
import { z } from 'zod';
import { regions } from './major.ts';
import { distance, matchKey, type Place } from './place.ts';

const binding = z.object({ value: z.string().min(1) }).transform(({ value }) => value);
const result = z.object({
  peak: binding.pipe(z.string().regex(/\/Q\d+$/)),
  name: binding,
  coord: binding,
  alias: binding.optional(),
  area: binding.optional(),
});

function point(wkt: string) {
  const match = /^Point\((\S+)\s+(\S+)\)$/.exec(wkt);
  const longitude = Number(match?.[1]);
  const latitude = Number(match?.[2]);
  if (!(Math.abs(longitude) <= 180 && Math.abs(latitude) <= 90)) {
    throw Error(`Invalid Wikidata coordinate: ${wkt}`);
  }
  return { longitude, latitude };
}

function uniqueLabels(labels: (string | undefined)[]) {
  return [...new Set(labels.filter((s) => s !== undefined))].sort();
}

function indexByName(rows: Place[]): ReadonlyMap<string, ReadonlySet<Place>> {
  const index = new Map<string, Set<Place>>();
  for (const row of rows) {
    for (const spelling of [row.name, ...row.aliases]) {
      const k = matchKey(spelling);
      if (!index.has(k)) index.set(k, new Set());
      index.get(k)!.add(row);
    }
  }
  return index;
}

export function enrich(rows: Place[], wikidataPath: string): void {
  const originalNames = indexByName(rows);

  const data = JSON.parse(readFileSync(wikidataPath, 'utf8'));
  const entries = z.array(result).nonempty().parse(data?.results?.bindings);
  const items = Map.groupBy(entries, (entry) => entry.peak.split('/').at(-1)!);
  for (const id of [...items.keys()].sort()) {
    if (id === 'Q4392285') continue; // Incorrect mountain range for 摩周岳 in this edition.
    const group = items.get(id)!;
    const name = group[0].name.split(' (')[0];
    const points = uniqueLabels(group.map((e) => e.coord)).map(point);
    const sameName = [...(originalNames.get(matchKey(name)) ?? [])];
    const candidates = sameName.filter((row) => points.every((p) => distance(row, p) < 500));
    if (candidates.length !== 1) continue;
    const row = candidates[0];
    for (const area of uniqueLabels(group.map((e) => e.area)).flatMap(regions)) {
      if (!row.areas.includes(area)) row.areas.push(area);
    }
    for (const label of uniqueLabels(group.map((e) => e.alias))) {
      const alias = label.split(/ \(|，/)[0].trim();
      // Alternative labels may also name nearby facilities and entire ranges.
      if (!/^[一-龥々ぁ-ゖァ-ヺー]+(?:山|岳|嶽|峯|峰|嶺|富士|頭|丸|ヌプリ|の塔|ノ塔|笈|ドッケ)$/u.test(alias)) continue;
      if (/(?:鉱山|連山|連峰|三山|霊山)$/u.test(alias)) continue;
      if (![row.name, ...row.aliases].some((s) => matchKey(s) === matchKey(alias))) row.aliases.push(alias);
    }
  }
}

async function* n03Boundaries(geojsonPath: string) {
  const input = createReadStream(geojsonPath);
  try {
    for await (const line of createInterface({ input, crlfDelay: Infinity })) {
      if (!line.includes('"N03_001"')) continue;
      const feature: Feature<Polygon | MultiPolygon> = JSON.parse(line.trim().replace(/,$/, ''));
      const prefecture = feature.properties?.N03_001;
      const geometry = feature.geometry;
      if (typeof prefecture !== 'string' || !prefecture || !['Polygon', 'MultiPolygon'].includes(geometry?.type)) {
        throw Error('Invalid N03 boundary');
      }
      const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
      for (const coordinates of polygons) yield { prefecture, coordinates };
    }
  } finally {
    input.destroy();
  }
}

export async function assignPrefectures(rows: Place[], geojsonPath: string): Promise<void> {
  const points = rows.filter((row) => !row.prefectures.length);
  if (!points.length) return;
  const index = new KDBush(points.length);
  for (const row of points) index.add(row.longitude, row.latitude);
  index.finish();

  for await (const { prefecture, coordinates } of n03Boundaries(geojsonPath)) {
    let west = Infinity,
      south = Infinity,
      east = -Infinity,
      north = -Infinity;
    for (const [x, y] of coordinates[0]) {
      west = Math.min(west, x);
      south = Math.min(south, y);
      east = Math.max(east, x);
      north = Math.max(north, y);
    }
    const polygon: Polygon = { type: 'Polygon', coordinates };
    for (const i of index.range(west, south, east, north)) {
      const row = points[i];
      const inside = booleanPointInPolygon([row.longitude, row.latitude], polygon, { ignoreBoundary: false });
      if (inside && !row.prefectures.includes(prefecture)) row.prefectures.push(prefecture);
    }
  }
  const missing = points.find((p) => !p.prefectures.length);
  if (missing) throw Error(`No N03 prefecture for ${missing.name} (${missing.source_ref})`);
}

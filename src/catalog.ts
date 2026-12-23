// Validation and romanization adapted from Powdercrawl (Apache-2.0).
import { join } from 'node:path';
import { z } from 'zod';
import { csv, table } from './csv.ts';
import { sampleDem, type DemSample } from './dem.ts';
import { enrich } from './enrich.ts';
import {
  coords,
  deduplicate,
  kana,
  list,
  locationKey,
  merge,
  readNatural,
  searchKey,
  text,
  type Place,
} from './place.ts';
import { prefectures } from './prefectures.ts';
import { romanize } from './romaji.ts';

const id = z.string().regex(/^mountain-(?!000000$)\d{6}$/);
const meters = z.int().min(-100).max(4000);
const height = z
  .string()
  .regex(/^-?\d+$/)
  .transform(Number)
  .pipe(meters);
const prefs = list(
  text.refine((s) => prefectures.has(s), 'Unknown prefecture'),
  true,
);
const location = z.strictObject({ mountain_id: id, name_ja: text, ...coords, prefectures: prefs });
const major = z.strictObject({
  name: text,
  readings: list(z.string().regex(kana), true),
  aliases: list(text),
  areas: list(text, true),
  prefectures: prefs,
  ...coords,
  source_ref: z.string().regex(/^gsi-major\/[1-9]\d*$/),
  listed_elevation_m: height,
});
const extra = z.strictObject({
  mountain_id: id,
  aliases: list(text, true),
  evidence_url: z.url({ protocol: /^https$/ }),
});
const sample = z.strictObject({
  mountain_id: id,
  ...coords,
  elevation_m: height.or(z.literal('').transform(() => null)),
});

export type Mountain = Place & { mountain_id: string };

function unique(values: string[], label: string) {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) throw Error('Duplicate ' + label + ': ' + value);
    seen.add(value);
  }
}

export function majorCsv(places: Place[]) {
  return csv(
    places.map((p) => ({
      ...p,
      readings: p.readings.join('|'),
      aliases: p.aliases.join('|'),
      areas: p.areas.join('|'),
      prefectures: p.prefectures.join('|'),
    })),
    Object.keys(major.shape),
  );
}

function registry(root: string) {
  const rows = table(join(root, 'locations.csv'), location);
  unique(
    rows.map((r) => r.mountain_id),
    'mountain ID',
  );
  unique(rows.map(locationKey), 'coordinates');
  return new Map(rows.map((r) => [locationKey(r), r]));
}

// A source update never allocates an ID or guesses which ID should move.
export function locationsCsv(places: Place[], root: string) {
  const known = registry(root);
  const rows = places.map((p) => {
    const old = known.get(locationKey(p));
    return {
      mountain_id: old?.name_ja === p.name ? old.mountain_id : '',
      name_ja: p.name,
      longitude: p.longitude,
      latitude: p.latitude,
      prefectures: p.prefectures.join('|'),
    };
  });
  unique(rows.map(locationKey), 'coordinates');
  rows.sort((a, b) => a.mountain_id.localeCompare(b.mountain_id));
  return csv(rows, Object.keys(location.shape));
}

export function catalog(root: string): Mountain[] {
  const peaks = table(join(root, 'major.csv'), major);
  unique(
    peaks.map((p) => p.source_ref),
    'GSI serial',
  );
  const places = merge(readNatural(join(root, 'natural.csv')), peaks);
  if (!places.length) throw Error('Empty inventory');
  enrich(places, join(root, 'wikidata.json'));
  const known = registry(root);
  const rows = places.map((p) => {
    const record = known.get(locationKey(p));
    if (!record || record.name_ja !== p.name) throw Error('Review ID for ' + p.name + ' at ' + locationKey(p));
    known.delete(locationKey(p));
    if (p.listed_elevation_m !== null && p.prefectures.join('|') !== record.prefectures.join('|'))
      throw Error('Review summit prefectures: ' + p.name);
    p.prefectures = record.prefectures;
    deduplicate(p);
    return { ...p, mountain_id: record.mountain_id };
  });
  if (known.size) throw Error('Unmatched ID: ' + known.values().next().value!.mountain_id);
  const byId = new Map(rows.map((r) => [r.mountain_id, r]));
  for (const { mountain_id, aliases } of table(join(root, 'aliases.csv'), extra)) {
    const row = byId.get(mountain_id);
    if (!row) throw Error('Unknown ID in aliases.csv: ' + mountain_id);
    row.aliases.push(...aliases);
  }
  const readings = z.array(z.string().regex(kana)).min(1);
  const names = z.array(text);
  for (const p of rows) {
    readings.parse(p.readings);
    names.parse([p.name, ...p.aliases, ...p.areas]);
    unique(p.prefectures, 'prefecture for ' + p.mountain_id);
    unique(
      [...new Set([p.name, ...p.readings].map(searchKey)), ...p.aliases.map(searchKey)],
      'alias for ' + p.mountain_id,
    );
  }
  return rows.sort((a, b) => a.mountain_id.localeCompare(b.mountain_id));
}

export function samples(root: string) {
  const rows = table(join(root, 'dem.csv'), sample);
  unique(
    rows.map((s) => s.mountain_id),
    'DEM sample',
  );
  return new Map(rows.map((s) => [s.mountain_id, s]));
}

export async function sampleCsv(root: string, cache: string, all: boolean, offline: boolean) {
  const points = catalog(root).filter((p) => p.listed_elevation_m === null);
  const previous = all ? new Map<string, DemSample>() : samples(root);
  const pending = points.filter((p) => {
    const old = previous.get(p.mountain_id);
    return !old || locationKey(p) !== locationKey(old);
  });
  console.log('Sampling ' + pending.length + ' of ' + points.length + ' representative points');
  for (const s of await sampleDem(pending, cache, offline)) {
    meters.nullable().parse(s.elevation_m);
    previous.set(s.mountain_id, s);
  }
  return csv(
    points.map((p) => previous.get(p.mountain_id)!),
    Object.keys(sample.shape),
  );
}

function spelling(reading: string) {
  const katakana = reading.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
  const name = romanize(katakana.replaceAll('ウェ', 'we').replaceAll('ゥ', 'ウ'));
  if (!/^[A-Z][a-z]*$/.test(name)) throw Error('Unhandled reading: ' + reading);
  return name;
}

export function assemble(rows: Mountain[], dem: Map<string, DemSample>) {
  const unused = new Set(dem.keys());
  const records = rows.map((p) => {
    const { mountain_id, readings, aliases, areas, longitude, latitude, source_ref } = p;
    const prefs = p.prefectures.map((name) => prefectures.get(name)!);
    let elevation_m = p.listed_elevation_m;
    const summit = elevation_m !== null;
    if (!summit) {
      const s = dem.get(mountain_id);
      if (!s || locationKey(p) !== locationKey(s)) throw Error('Missing or stale DEM sample: ' + mountain_id);
      elevation_m = s.elevation_m;
      unused.delete(mountain_id);
    }
    return {
      mountain_id,
      name_ja: p.name,
      readings,
      aliases,
      romaji: [...new Set([...readings, ...aliases.filter((a) => kana.test(a))].map(spelling))],
      prefecture_ids: prefs.map((v) => v.id),
      prefecture_codes: prefs.map((v) => v.code),
      region_ids: [...new Set(prefs.map((v) => v.region))],
      areas,
      point_type: summit ? 'summit' : 'representative',
      longitude,
      latitude,
      elevation_m,
      elevation_source: summit ? 'gsi-major' : elevation_m === null ? null : 'gsi-dem10b',
      source_ref,
      prefectures: p.prefectures,
    };
  });
  if (unused.size) throw Error('Unexpected DEM sample: ' + unused.values().next().value);
  return records;
}

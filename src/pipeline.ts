import { createHash } from 'node:crypto';
import { createReadStream, readFileSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parse } from 'csv-parse/sync';
import { assemble, catalog, locationsCsv, majorCsv, samples } from './catalog.ts';
import { csv } from './csv.ts';
import { assignPrefectures } from './enrich.ts';
import { parseMajor } from './major.ts';
import { merge, readNatural } from './place.ts';
import sources from '../data/source-versions.json' with { type: 'json' };

const sha256 = (s: string | Buffer) => createHash('sha256').update(s).digest('hex');
function check(path: string, actual: string, expected: string) {
  if (actual !== expected) throw Error('Review changed source ' + path + ' (SHA-256 ' + actual + ')');
}

export function save(directory: string, name: string, value: string) {
  mkdirSync(directory, { recursive: true });
  const path = join(directory, name);
  const temp = path + '.' + process.pid + '.partial';
  writeFileSync(temp, value);
  renameSync(temp, path);
}

// Rebuild the two input tables from the large or version-sensitive upstream files.
export async function extract(cache: string) {
  const major = sources['gsi-major'];
  const csvBody = readFileSync(join(cache, basename(major.csv)));
  const page = readFileSync(join(cache, basename(major.areas)));
  check(major.csv, sha256(csvBody), major.sha256);
  check(major.areas, sha256(page), major.areas_sha256);
  const peaks = parseMajor(csvBody, page);
  if (peaks.length !== major.points) throw Error('Unexpected major summit count');
  const summaries = majorCsv(peaks); // merge() adds names to summit objects.

  const n03 = sources['mlit-n03'];
  const path = join(cache, n03.file);
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  check(path, hash.digest('hex'), n03.sha256);
  const places = merge(readNatural('data/natural.csv'), peaks);
  await assignPrefectures(places, path);
  return { 'major.csv': summaries, 'locations.csv': locationsCsv(places, 'data') };
}

function json(value: unknown) {
  return JSON.stringify(value, null, 2) + '\n';
}

export function release() {
  const version = readFileSync('data/version.txt', 'utf8').trim();
  if (!/^v\d{4}\.(0[1-9]|1[0-2])\.[1-9]\d*$/.test(version)) throw Error('Invalid release version');
  check('natural.csv', sha256(readFileSync('data/natural.csv')), sources['gsi-natural'].sha256);
  check('wikidata.json', sha256(readFileSync('data/wikidata.json')), sources.wikidata.sha256);

  const rows = assemble(catalog('data'), samples('data'));
  const columns = Object.keys(rows[0]);
  const flat = rows.map((p) =>
    Object.fromEntries(Object.entries(p).map(([k, v]) => [k, Array.isArray(v) ? v.join('|') : v])),
  );
  const features = rows.map(({ longitude, latitude, ...properties }) => ({
    type: 'Feature',
    id: properties.mountain_id,
    geometry: { type: 'Point', coordinates: [longitude, latitude] },
    properties,
  }));

  const summary = {
    name: 'MountainSet JP',
    version,
    schema_version: 1,
    license: 'CC-BY-4.0',
    attribution: 'See LICENSE for credits and third-party terms.',
    points: rows.length,
    summits: rows.filter((p) => p.point_type === 'summit').length,
    representatives: rows.filter((p) => p.point_type === 'representative').length,
    missing_elevations: rows.filter((p) => p.elevation_m === null).length,
    prefectures: new Set(rows.flatMap((p) => p.prefecture_codes)).size,
    csv: { columns, encoding: 'UTF-8', list_separator: '|', missing: '' },
    sources,
    input_sha256: Object.fromEntries(
      ['natural-tiles.txt', 'natural.csv', 'major.csv', 'locations.csv', 'wikidata.json', 'dem.csv', 'aliases.csv'].map(
        (name) => [name, sha256(readFileSync(join('data', name)))],
      ),
    ),
    alias_evidence: parse(readFileSync('data/aliases.csv'), { columns: true }),
  };
  const files = {
    'mountains.csv': csv(flat, columns),
    'mountains.geojson': JSON.stringify({ type: 'FeatureCollection', features }) + '\n',
    'metadata.json': json(summary),
    LICENSE: readFileSync('data/LICENSE', 'utf8'),
  };
  const sums = Object.entries(files)
    .map(([name, body]) => sha256(body) + '  ' + name + '\n')
    .join('');
  return { ...files, SHA256SUMS: sums };
}

export function verify(directory: string, files: ReturnType<typeof release>) {
  for (const [name, body] of Object.entries(files)) {
    if (!readFileSync(join(directory, name)).equals(Buffer.from(body))) throw Error('Stale or corrupt output: ' + name);
  }
}

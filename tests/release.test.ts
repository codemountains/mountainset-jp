import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse } from 'csv-parse/sync';
import { release, save, verify } from '../src/pipeline.ts';

const files = release();
const rows: Record<string, string>[] = parse(files['mountains.csv'], { columns: true });
const byId = new Map(rows.map((r) => [r.mountain_id, r]));
const metadata = JSON.parse(files['metadata.json']);

test('nationwide edition retains the established IDs and the original shared CSV fields', () => {
  assert.equal(byId.size, rows.length);
  assert.equal(metadata.points, rows.length);
  assert.equal(metadata.summits, 1059);
  assert.equal(metadata.representatives, 15996);
  assert.equal(metadata.missing_elevations, 0);
  assert.equal(metadata.prefectures, 47);
  assert.deepEqual(metadata.csv.columns, Object.keys(rows[0]));
  for (const [i, row] of rows.entries()) {
    if (i) assert.ok(row.mountain_id > rows[i - 1].mountain_id);
    assert.equal(row.elevation_source, row.point_type === 'summit' ? 'gsi-major' : 'gsi-dem10b');
  }
});

test('initial edition reproduces all 17,055 Powdercrawl records', { skip: metadata.version !== 'v2026.12.1' }, () => {
  assert.equal(rows.length, 17055);
  // Frozen migration baseline: Powdercrawl master.csv, without the appended Japanese names.
  const common = files['mountains.csv'].replace(/,[^,\n]*$/gm, '');
  assert.equal(
    createHash('sha256').update(common).digest('hex'),
    '87180a2f8f87e60dc59fd14fe246493fbb71c99b948a6558525a82eac624671e',
    'mountains.csv differs from the published v2026.12.1. If you meant to change it, set data/version.txt to the next version.',
  );
});

test('border peaks, variant characters, homonyms, massif labels and readings survive the full merge', () => {
  const fuji = byId.get('mountain-000396')!;
  assert.deepEqual(
    [fuji.name_ja, fuji.source_ref, fuji.elevation_m, fuji.prefectures],
    ['富士山', 'gsi-major/396', '3776', '山梨県|静岡県'],
  );
  assert.equal(byId.get('mountain-000348')!.prefecture_codes, '11|19|20');
  assert.equal(byId.get('mountain-005708')!.aliases, '𥹖塚');
  assert.equal(byId.get('mountain-000026')!.romaji, 'Uenshiridake|Wenshiridake');
  assert.match(byId.get('mountain-000463')!.aliases, /白馬乗鞍岳/);
  assert.doesNotMatch(byId.get('mountain-000546')!.aliases, /白馬/);
  assert.equal(byId.get('mountain-000156')!.name_ja, '八甲田山（大岳）');
  assert.equal(byId.get('mountain-014913')!.name_ja, '八甲田山');
  assert.equal(byId.get('mountain-014913')!.point_type, 'representative');
});

test('GeoJSON points and properties agree with every CSV record', () => {
  const geo = JSON.parse(files['mountains.geojson']);
  assert.equal(geo.type, 'FeatureCollection');
  assert.equal(geo.features.length, rows.length);
  for (const [i, { longitude, latitude, ...props }] of rows.entries()) {
    const feature = geo.features[i];
    assert.equal(feature.type, 'Feature');
    assert.equal(feature.id, props.mountain_id);
    assert.deepEqual(feature.geometry, { type: 'Point', coordinates: [+longitude, +latitude] });
    assert.deepEqual(Object.keys(feature.properties), Object.keys(props));
    for (const [key, v] of Object.entries(feature.properties)) {
      assert.equal(Array.isArray(v) ? v.join('|') : String(v ?? ''), props[key]);
    }
  }
});

test('checksums cover all assets, and stale or edited files fail verification', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'mountainset-release-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [name, body] of Object.entries(files)) save(dir, name, body);
  const sums = files.SHA256SUMS.trim().split('\n');
  assert.equal(sums.length, 4);
  for (const name of ['mountains.csv', 'mountains.geojson', 'metadata.json', 'LICENSE'] as const) {
    assert.ok(sums.includes(createHash('sha256').update(files[name]).digest('hex') + '  ' + name));
  }
  verify(dir, files);
  writeFileSync(join(dir, 'mountains.csv'), 'stale');
  assert.throws(() => verify(dir, files), /mountains.csv/);
});

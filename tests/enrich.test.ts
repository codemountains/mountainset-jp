import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { assignPrefectures, enrich } from '../src/enrich.ts';
import type { Place } from '../src/place.ts';

function file(t: TestContext, text: string) {
  const dir = mkdtempSync(join(tmpdir(), 'mountainset-enrich-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'input');
  writeFileSync(path, text);
  return path;
}

function mountain(longitude: number, name = '試験岳'): Place {
  return {
    name,
    readings: ['しけんだけ'],
    longitude,
    latitude: 36,
    aliases: [],
    areas: [],
    prefectures: [],
    listed_elevation_m: null,
    source_ref: 'gsi-natural/15/29036/12867',
  };
}

function item(id: string, alias: string, lon = 139, name = '試験嶽 (テスト)') {
  return {
    peak: { value: 'http://www.wikidata.org/entity/' + id },
    coord: { value: `Point(${lon} 36)` },
    name: { value: name },
    alias: { value: alias },
    area: { value: '飛騨山脈' },
  };
}

test('Wikidata folds names and adds only mountain aliases for an unambiguous point', (t) => {
  const rows = [mountain(139), mountain(139.1)];
  const bindings = ['試験岳', '試験山荘', '試験連峰', '見本山 (旧名)', '見本山'].map((s) => item('Q1', s));
  enrich(rows, file(t, JSON.stringify({ results: { bindings } })));
  assert.deepEqual(rows[0].aliases, ['見本山']);
  assert.deepEqual(rows[0].areas, ['北アルプス', '飛騨山脈']);
  assert.deepEqual(rows[1].aliases, []);
  assert.deepEqual(rows[1].areas, []);
});

test('Wikidata rejects ambiguous, inconsistent and excluded matches', (t) => {
  const rows = [mountain(139), mountain(139.001), mountain(140), mountain(141, '摩周岳')];
  const bindings = [
    item('Q1', '見本山'),
    item('Q2', '見本岳', 140),
    item('Q2', '見本岳', 140.01),
    item('Q4392285', '見本峰', 141, '摩周岳'),
  ];
  enrich(rows, file(t, JSON.stringify({ results: { bindings } })));
  for (const row of rows) {
    assert.deepEqual(row.areas, []);
    assert.deepEqual(row.aliases, []);
  }
});

test('only original aliases can identify a point, and malformed coordinates abort', (t) => {
  const row = mountain(139, '試作岳');
  row.aliases.push('試験岳');
  const bindings = [item('Q1', '見本山'), item('Q2', '別名山', 139, '見本山')];
  const input = () => file(t, JSON.stringify({ results: { bindings } }));
  enrich([row], input());
  assert.deepEqual(row.aliases, ['試験岳', '見本山']);
  bindings[0].coord.value = 'Point(139 NaN)';
  assert.throws(() => enrich([row], input()), /Invalid Wikidata coordinate/);
});

test('N03 tests polygon holes and common boundaries and preserves listed prefectures', async (t) => {
  const ring = (l: number, r: number, h = 1) => [
    [l, 36 - h],
    [r, 36 - h],
    [r, 36 + h],
    [l, 36 + h],
    [l, 36 - h],
  ];
  const feature = (name: string, type: string, coordinates: number[][][] | number[][][][]) =>
    JSON.stringify({ type: 'Feature', properties: { N03_001: name }, geometry: { type, coordinates } });
  const features = [
    feature('長野県', 'Polygon', [ring(137, 139), ring(137.5, 138.5, 0.5)]),
    feature('山梨県', 'MultiPolygon', [[ring(139, 140)], [ring(137.5, 138.5, 0.5)]]),
    feature('山梨県', 'Polygon', [ring(139, 140)]),
  ];
  const rows = [mountain(137.2), mountain(138), mountain(139), mountain(139.5), mountain(139.5)];
  rows[4].prefectures.push('静岡県');
  const data = '{"type":"FeatureCollection","features":[\n' + features.join(',\n') + '\n]}';
  await assignPrefectures(rows, file(t, data));
  assert.deepEqual(
    rows.map((p) => p.prefectures),
    [['長野県'], ['山梨県'], ['長野県', '山梨県'], ['山梨県'], ['静岡県']],
  );
  await assert.rejects(assignPrefectures([mountain(141)], file(t, data)), /No N03 prefecture/);
});

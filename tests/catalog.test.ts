import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { assemble, candidateLocationsCsv, catalog, sampleCsv, samples } from '../src/catalog.ts';
import { merge, type Place } from '../src/place.ts';

const peak = '乗鞍岳,のりくらだけ,,北アルプス,新潟県|長野県,137.799157,36.788274,gsi-major/463,2469';
const natural = '28904,12855,137.550403,36.107018,乗鞍岳,のりくらだけ,,,0';
const first = 'mountain-000001,乗鞍岳,137.550403,36.107018,岐阜県';
const second = 'mountain-000002,乗鞍岳,137.799157,36.788274,新潟県|長野県';
const alias = 'mountain-000002,白馬乗鞍岳|はくばのりくらだけ,https://example.org/map';
const sample = 'mountain-000001,137.550403,36.107018,';
function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'mountainset-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  function set(name: string, ...rows: string[]) {
    const header = readFileSync('data/' + name + '.csv', 'utf8').split('\n', 1)[0];
    writeFileSync(join(root, name + '.csv'), [header, ...rows, ''].join('\n'));
  }
  set('locations', second, first);
  set('natural', natural);
  set('major', peak);
  set('aliases', alias);
  set('dem', sample);
  const binding = {
    peak: { value: 'https://www.wikidata.org/entity/Q1' },
    name: { value: '別の山' },
    coord: { value: 'Point(140 35)' },
  };
  writeFileSync(join(root, 'wikidata.json'), JSON.stringify({ results: { bindings: [binding] } }));
  return { root, set, build: () => assemble(catalog(root), samples(root)) };
}

test('IDs belong to reviewed points, independent of order and homonyms', (t) => {
  const { set, root, build } = fixture(t);
  const original = build();
  assert.deepEqual(
    original.map((x) => x.mountain_id),
    ['mountain-000001', 'mountain-000002'],
  );
  assert.deepEqual(original[0].aliases, []);
  assert.deepEqual(original[1].romaji, ['Norikuradake', 'Hakubanorikuradake']);
  set('locations', first, second);
  assert.deepEqual(build(), original);
  set('natural', natural.replace('乗鞍岳', '乗鞍'));
  assert.throws(build, /Review ID/);
  set('locations', first.replace('乗鞍岳', '乗鞍'), second);
  assert.equal(build()[0].mountain_id, 'mountain-000001');
  const [p] = catalog(root);
  assert.match(candidateLocationsCsv([{ ...p, longitude: p.longitude + 0.01 }], root), /\n,乗鞍,/);
});

test('reject duplicate IDs, wrong tiles, lost rows and invalid source fields', (t) => {
  const { set, build } = fixture(t);
  set('locations', first, second.replace('000002', '000001'));
  assert.throws(build, /Duplicate mountain ID/);
  set('locations', first, first.replace('000001', '000002'));
  assert.throws(build, /Duplicate coordinates/);
  set('locations', first, second);
  set('natural', natural.replace('28904', '28905'));
  assert.throws(build, /Wrong tile/);
  set('natural');
  assert.throws(build, /Unmatched ID/);
  set('natural', natural);
  for (const [field, replacement] of [
    ['乗鞍岳', '=cmd'],
    ['新潟県', '新潟'],
    ['2469', '1e3'],
    ['のりくらだけ', ''],
    ['137.799157', 'NaN'],
  ]) {
    set('major', peak.replace(field, replacement));
    assert.throws(build, /major.csv:2/);
  }
});

test('supplemental aliases require distinct spelling, known IDs and HTTPS evidence', (t) => {
  const { set, build } = fixture(t);
  for (const [field, replacement] of [
    ['000002', '999999'],
    ['https:', 'http:'],
    ['白馬乗鞍岳', 'ﾉﾘｸﾗﾀﾞｹ'],
    ['白馬乗鞍岳', '八ヶ岳|八ケ岳'],
    ['白馬乗鞍岳', '＋cmd'],
  ]) {
    set('aliases', alias.replace(field, replacement));
    assert.throws(build, /alias|Unknown ID/);
  }
});

test('DEM matches exactly once per representative point, including zero and missing', async (t) => {
  const { root, set, build } = fixture(t);
  const [p, s] = build();
  assert.equal(p.elevation_m, null);
  assert.equal(p.elevation_source, null);
  assert.equal(s.elevation_m, 2469);
  set('dem', sample + '0');
  assert.equal(build()[0].elevation_m, 0);
  assert.equal(build()[0].elevation_source, 'gsi-dem10b');
  assert.equal(await sampleCsv(root, root, false, true), readFileSync(join(root, 'dem.csv'), 'utf8'));
  await assert.rejects(sampleCsv(root, root, true, true), /Missing DEM tile/);
  set('dem', sample.replace('36.107018', '36.107019'));
  assert.throws(build, /stale DEM/);
  set('dem', sample, sample);
  assert.throws(build, /Duplicate DEM/);
  set('dem', sample, sample.replace('000001', '000002'));
  assert.throws(build, /Unexpected DEM/);
});

test('nearby massif and summit stay distinct and ambiguous readings are not merged', () => {
  const make = (name: string, longitude = 139): Place => ({
    name,
    readings: ['やま'],
    areas: [],
    aliases: [],
    prefectures: [],
    longitude,
    latitude: 36,
    source_ref: 'gsi-natural/15/29036/12867',
    listed_elevation_m: null,
  });
  const summit = { ...make('山（東岳）'), listed_elevation_m: 1000, source_ref: 'gsi-major/1' };
  const massif = make('山', 139.001);
  const distant = make('東岳', 139.1);
  const a = make('甲山', 139.0001),
    b = make('乙山', 139.0002);
  const [merged, ...others] = merge([massif, make('東嶽', 139.002), distant, a, b], [summit]);
  assert.deepEqual(others, [massif, distant, a, b]);
  assert.deepEqual(merged, { ...summit, readings: ['やま', 'やま'], aliases: ['東嶽'] });
  assert.deepEqual(summit.aliases, []);
});

import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { survey } from '../src/natural.ts';

const peak = {
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [138.727411, 35.360613] },
  properties: {
    class: 'NNFPt',
    type: '山',
    name: '試験山',
    kana: 'しけんさん,しけんざん',
    Aname: '試験岳',
    Akana: 'しけんだけ',
    gaijiFlg: '0',
  },
};
const collection = (...features: unknown[]) => JSON.stringify({ type: 'FeatureCollection', features });
const expected =
  'x,y,lon,lat,name,kana,Aname,Akana,gaijiFlg\n' +
  '29011,12939,138.727411,35.360613,試験山,"しけんさん,しけんざん",試験岳,しけんだけ,0\n';

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'natural-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const list = join(root, 'tiles.txt');
  await writeFile(list, '29011 12939 12939\n');
  return { root, list, tile: join(root, '29011-12939.geojson') };
}

test('survey writes only validated GeoJSON to cache and produces offline CSV with aliases and readings', async (t) => {
  const { root, list, tile } = await fixture(t);
  const body = collection({ ...peak, properties: { type: '峠' } }, peak, peak);
  const fetch = t.mock.method(globalThis, 'fetch', async (url: string) => {
    assert.equal(url, 'https://cyberjapandata.gsi.go.jp/xyz/experimental_nnfpt/15/29011/12939.geojson');
    return new Response(body);
  });
  assert.equal(await survey(list, root, false), expected);
  assert.equal(await readFile(tile, 'utf8'), body);
  assert.equal(await survey(list, root, true), expected);
  assert.equal(await survey(list, root, false), expected);
  assert.equal(fetch.mock.callCount(), 1);
});

test('an empty tile cannot populate the cache or silently shrink the survey', async (t) => {
  const { root, list } = await fixture(t);
  t.mock.method(globalThis, 'fetch', async () => new Response(collection()));
  await assert.rejects(survey(list, root, false), /29011-12939/);
  assert.deepEqual(await readdir(root), ['tiles.txt']);
});

test('offline mode rejects missing and corrupt input without fetching', async (t) => {
  const { root, list, tile } = await fixture(t);
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('offline'));
  await assert.rejects(survey(list, root, true), /29011-12939/);
  for (const body of [
    '{}',
    collection({ ...peak, geometry: { type: 'Point', coordinates: [138, 35] } }),
    collection({ ...peak, properties: { ...peak.properties, kana: '' } }),
    collection(peak, { ...peak, properties: { ...peak.properties, name: '別名' } }),
  ]) {
    await writeFile(tile, body);
    await assert.rejects(survey(list, root, true), /29011-12939/);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('tile coordinates are mandatory z15 integers', async (t) => {
  const { root, list } = await fixture(t);
  for (const inventory of ['', '1', '1 32768', '0 -1', '1.5 2', '1 /2']) {
    await writeFile(list, inventory);
    await assert.rejects(survey(list, root, true), /tile list/);
  }
});

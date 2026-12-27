import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { release } from '../src/pipeline.ts';

const documents = ['README', 'CONTRIBUTING', 'docs/updating-data'];
const read = (path: string) => readFileSync(path, 'utf8');
const matches = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((m) => m[1]);
const code = (text: string) => matches(text, /^( *```\w+\n.*?^ *```)$/gms);
const headings = (text: string) => matches(text.replace(/^ *```.*?^ *```$/gms, ''), /^(#+) /gm);
const links = (text: string) => matches(text, /\]\(([^)\s]+)\)/g);

for (const name of documents) {
  const [english, japanese] = [name + '.md', name + '.ja.md'];

  test(name + ' has the same sections, commands and links in both languages', () => {
    const [en, ja] = [read(english), read(japanese)];
    const targets = (text: string) => [
      ...new Set(links(text).map((link) => link.replace('.ja.md', '.md').replace(/#.*/, ''))),
    ].sort();
    assert.deepEqual(headings(ja), headings(en));
    assert.deepEqual(code(ja), code(en));
    assert.deepEqual(targets(ja), targets(en));
  });

  test(name + ' links only to files in the repository', () => {
    for (const path of [english, japanese]) {
      for (const link of links(read(path)).filter((s) => !/^(https:|#)/.test(s))) {
        assert.ok(existsSync(join(dirname(path), link.replace(/#.*/, ''))), path + ' -> ' + link);
      }
    }
  });
}

test('README counts, fields and sample record match the generated release', () => {
  const files = release();
  const metadata = JSON.parse(files['metadata.json']);
  const { features } = JSON.parse(files['mountains.geojson']);
  for (const path of ['README.md', 'README.ja.md']) {
    const text = read(path);
    for (const count of [metadata.points, metadata.summits, metadata.representatives]) {
      assert.ok(text.includes(count.toLocaleString('en-US')), path + ' does not state ' + count);
    }
    const table = text.split(/^\| (?:Field|フィールド) \|.*$/m)[1].split('\n\n')[0];
    const fields = table.split('\n').flatMap((row) => matches(row.split('|')[1] ?? '', /`(\w+)`/g));
    assert.deepEqual(fields.sort(), [...metadata.csv.columns].sort());

    const sample = JSON.parse(matches(text, /^```json\n(.*?)^```$/gms)[0]);
    assert.deepEqual(
      sample,
      features.find((f: { id: string }) => f.id === sample.id),
      path + ' has an outdated sample record. Copy it from dist/mountains.geojson.',
    );
  }
});

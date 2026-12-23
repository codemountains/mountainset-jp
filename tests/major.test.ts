import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseMajor, regions } from '../src/major.ts';

// Original CP932 bytes of GSI's 2026-03-31 CSV header, 蔵王山＜?風岳＞ and 富士山＜剣ヶ峯＞.
const header =
  'mEGU1CyN9Yj4lNSNhiyOUpa8gYOOUpK4lryBhCyOUpa8guaC3YGDjlKSuJa8guaC3YGELJVXjYKSbChtKSyO7ZXKLJNzk7mVe4ynLIjck3gsjG+TeA==';
const zao =
  'MjE0LDIwNC0zLJGgiaSOUoGDP5WXiniBhCyCtIKogqSCtILxgWmCtIKogqSCs4LxgWqBg4LRguWCpILUgr6Cr4GELDE4MjUslVeNgpNfLIt7j+mMpywzOC4wOTU3MDcsMTQwLjQ3NjEzNQ==';
const fuji =
  'Mzk2LDM2OCyVeI5tjlKBg4yVg5aV9YGELILTgraCs4LxgYOCr4LxgqqC3YLLgYQsMzc3NiyRqpLok18sjlKXnIynIJDDiaqMpywzNS4zNjA3MzgsMTM4LjcyNzM3Mw==';

function csv(...rows: string[]) {
  return Buffer.concat([header, ...rows].flatMap((row) => [Buffer.from(row, 'base64'), Buffer.from('\r\n')]));
}

function page(...points: string[]) {
  const rows = points.map(
    (point) =>
      `<tr><td></td><td></td><td>奥羽山脈南部</td><td></td><td class="bl">${point}</td><td></td><td>Ｒ6標高改訂</td></tr>`,
  );
  return Buffer.from(`<table><tr><th>山名</th></tr>${rows.join('\n')}</table>`);
}

const zaoPosition = '38°05′45″<br>140°28′34″';
const fujiPosition = '35°21′39″<br>138°43′39″';

test('major summits use CSV position and height, restore missing characters and retain alternate names', () => {
  const [peak] = parseMajor(csv(zao), page(zaoPosition));
  assert.deepEqual(peak, {
    name: '蔵王山（屛風岳）',
    readings: ['ざおうざん'],
    aliases: ['蔵王山', '屛風岳', 'ざおうさん', 'びょうぶだけ'],
    areas: ['奥羽山脈南部'],
    prefectures: ['宮城県'],
    latitude: 38.095707,
    longitude: 140.476135,
    source_ref: 'gsi-major/214',
    listed_elevation_m: 1825,
  });
});

test('Fuji is indexed under both prefectures and both summit spellings', () => {
  const [peak] = parseMajor(csv(fuji), page(fujiPosition));
  assert.equal(peak.name, '富士山');
  assert.deepEqual(peak.prefectures, ['山梨県', '静岡県']);
  assert.deepEqual(peak.aliases, ['剣ヶ峯', '剣ヶ峰', 'けんがみね']);
});

test('reject missing rows, duplicate serials and misaligned or missing positions', () => {
  assert.throws(() => parseMajor(csv(zao), page()), /row count/);
  assert.throws(() => parseMajor(csv(zao, zao), page(zaoPosition, zaoPosition)), /row 2/);
  assert.throws(() => parseMajor(csv(zao, fuji), page(fujiPosition, zaoPosition)), /coordinate mismatch/);
  assert.throws(() => parseMajor(csv(zao), page('')), /coordinate mismatch/);
});

test('range names resolve known inline glyphs and reject unknown ones', () => {
  assert.deepEqual(regions('<img src=img/g.gif alt="ひだ"> 山脈'), ['北アルプス', '飛騨山脈']);
  assert.deepEqual(regions('木曽山脈'), ['中央アルプス', '木曽山脈']);
  assert.deepEqual(regions('赤石山脈北部'), ['南アルプス', '赤石山脈北部']);
  assert.throws(() => regions('<img alt="未確認">'), /Invalid mountain range/);
});

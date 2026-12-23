import { parse } from 'csv-parse/sync';
import type { Place } from './place.ts';

const columns = '連番,索引番号,山名＜山頂名＞,山名よみ＜山頂名よみ＞,標高値(m),種別,都道府県,緯度,経度';

// The 2026-03-31 PDF identifies four glyphs lost in the CP932 export.
// Match both the row number and the original title to avoid silent substitutions.
const corrections = new Map([
  ['207/薬?山', '薬萊山'],
  ['214/蔵王山＜?風岳＞', '蔵王山＜屛風岳＞'],
  ['242/?差岳', '朳差岳'],
  ['701/?風山', '屛風山'],
]);

export function regions(area: string): string[] {
  const name = area
    .replace(/<img [^>]*alt="ひだ">/g, '飛騨')
    .replace(/<img [^>]*alt="とかられっとう">/g, 'トカラ列島')
    .replace(/\s/g, '');
  if (!name || name.includes('<')) throw Error(`Invalid mountain range: ${area}`);
  if (name.startsWith('飛騨山脈')) return ['北アルプス', name];
  if (name.startsWith('木曽山脈')) return ['中央アルプス', name];
  if (name.startsWith('赤石山脈')) return ['南アルプス', name];
  return [name];
}

function terms(text: string): string[] {
  return text.split(/[（）()＜＞、・\[\]\s]+/).filter(Boolean);
}

function names(serial: string, title: string, kana: string, notes: string) {
  const fixed = corrections.get(`${serial}/${title}`) ?? title;
  const spellings = terms(fixed);
  const [reading, ...otherReadings] = terms(kana);
  const main = spellings[0];
  if (!main || !reading || fixed.includes('?')) throw Error(`Invalid GSI name at ${serial}: ${title}`);

  // ＜＞ identifies a particular summit of a massif. （） gives alternate spellings.
  const peak = fixed.match(/＜([^＜＞]+)＞/)?.[1];
  if (fixed.includes('＜') && !peak) throw Error(`Invalid peak name: ${title}`);
  const name = peak && main !== '富士山' ? `${main}（${terms(peak)[0]}）` : main;
  const note = notes.split(/[ＨHＲR][0-9０-９]+|山名変更|山名（よみ）訂正|山頂名追加/)[0];
  const extra = /標高|最高峰/.test(note) ? [] : terms(note);
  if (name === '富士山') extra.push('剣ヶ峰');
  const isKana = (value: string) => /^[ぁ-ゖー]+$/.test(value);
  const aliases = new Set([
    ...spellings,
    ...extra.filter((s) => !isKana(s)),
    ...otherReadings,
    ...extra.filter(isKana),
  ]);
  aliases.delete(name);
  aliases.delete(reading);
  return { name, readings: [reading], aliases: [...aliases] };
}

export function parseMajor(csv: Buffer, html: Buffer): Place[] {
  const [header, ...rows]: string[][] = parse(new TextDecoder('shift_jis', { fatal: true }).decode(csv));
  if (header?.join(',') !== columns) throw Error('Unexpected GSI major CSV header');
  const page = new TextDecoder('utf-8', { fatal: true }).decode(html);
  const table = [...page.matchAll(/<tr>(.*?)<\/tr>/gs)].slice(1);
  if (!rows.length || rows.length !== table.length) throw Error('GSI table row count mismatch');

  const seen = new Set<string>();
  return rows.map(([serial, , title, kana, height, , prefectures, lat, lon], index) => {
    const cells = [...table[index][1].matchAll(/<td\b[^>]*>(.*?)<\/td>/gs)].map((match) => match[1]);
    if (
      cells.length !== 7 ||
      !/^[1-9]\d*$/.test(serial) ||
      seen.has(serial) ||
      !prefectures.trim() ||
      !/^\d+$/.test(height) ||
      Number(height) > 4000
    ) {
      throw Error(`Unexpected GSI major row ${index + 1}`);
    }
    seen.add(serial);
    // The HTML supplies notes and region only. Check the pairing against its
    // rounded, older DMS coordinates, then preserve the CSV position.
    const latitude = Number(lat);
    const longitude = Number(lon);
    const dms = [...cells[4].matchAll(/(\d+)°([0-5]?\d)′([0-5]?\d)″/g)].map(
      ([, d, m, s]) => Number(d) + Number(m) / 60 + Number(s) / 3600,
    );
    if (
      dms.length !== 2 ||
      !(latitude >= 20 && latitude <= 46 && longitude >= 122 && longitude <= 154) ||
      Math.abs(latitude - dms[0]) > 0.002 ||
      Math.abs(longitude - dms[1]) > 0.002
    ) {
      throw Error(`GSI coordinate mismatch at ${serial}: ${title}`);
    }
    return {
      ...names(serial, title, kana, cells[6]),
      areas: regions(cells[2]),
      prefectures: prefectures.trim().split(/\s+/),
      latitude,
      longitude,
      source_ref: `gsi-major/${serial}`,
      listed_elevation_m: Number(height),
    };
  });
}

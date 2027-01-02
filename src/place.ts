import { z } from 'zod';
import { table } from './csv.ts';
import { project } from './geo.ts';

export type Position = { longitude: number; latitude: number };
export type Place = Position & {
  name: string;
  readings: string[];
  aliases: string[];
  areas: string[];
  prefectures: string[];
  source_ref: string;
  listed_elevation_m: number | null;
};

export const locationKey = (p: Position) => p.longitude + ',' + p.latitude;
export const matchKey = (s: string) =>
  s
    .normalize('NFKC')
    .replace(/[ケがガ峯嶽ツノ龍萊ェ]/g, (c) => 'ヶヶヶ峰岳ッの竜莱エ'['ケがガ峯嶽ツノ龍萊ェ'.indexOf(c)]);

export const searchKey = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replaceAll('ゖ', 'け');

export const summitName = (massif: string, peak: string) => `${massif}（${peak}）`;
const peakName = (name: string) => name.match(/（(.+)）$/)?.[1] ?? name;

export function distance(a: Position, b: Position) {
  return (
    111200 * Math.hypot(a.latitude - b.latitude, (a.longitude - b.longitude) * Math.cos((a.latitude * Math.PI) / 180))
  );
}

export const text = z
  .string()
  .min(1)
  .refine((s) => s.trim() === s && !/^[=+@-]|[|\p{C}\uFFFD]/u.test(s.normalize('NFKC')));
export const kana = /^[ぁ-ゖー]+$/;
export const list = (item: z.ZodString, required = false) =>
  z
    .string()
    .transform((s) => (s ? s.split('|') : []))
    .pipe(z.array(item).min(required ? 1 : 0));
const coordinate = (min: number, max: number) =>
  z
    .string()
    .regex(/^\d+(?:\.\d{1,6})?$/)
    .transform(Number)
    .pipe(z.number().min(min).max(max));
export const coords = { longitude: coordinate(122, 154), latitude: coordinate(20, 46) };

const natural = z.strictObject({
  x: z.string().regex(/^\d+$/),
  y: z.string().regex(/^\d+$/),
  lon: coords.longitude,
  lat: coords.latitude,
  name: text,
  kana: text,
  Aname: text.or(z.literal('')),
  Akana: text.or(z.literal('')),
  gaijiFlg: z.string(),
});

const correctedNames = new Map([
  ['28196/13245/祗園山', '祇園山'],
  ['28323/13360/笠祓岳', '笠祇岳'],
  ['28347/13276/失筈岳', '矢筈岳'],
  ['28435/13011/樋佐毛川', '樋佐毛山'],
  ['28456/12964/太平山', '大平山'],
  ['28764/12898/栄螺が岳', '蠑螺が岳'],
  ['28945/12892/高鳥谷山', '高烏谷山'],
  ['29142/12543/堂ヶ蜂山', '堂ヶ峰山'],
  ['29208/12285/芽岳', '茅岳'],
  ['29251/12446/兜明神獄', '兜明神岳'],
  ['29419/11922/辺留加蜂', '辺留加峰'],
]);
// experimental_anno, ftCode 0312
const correctedAliases = new Map([
  ['28216/13176/逢莱山', '蓬莱山'], // 46797-11952-i-112
  ['28627/13004/嫦峨山', '嫦娥山'], // 48423-12519-i-141 (y=13003)
  ['28963/12735/砦殿山', '岩殿山'], // 49752-13380-i-39
  ['29046/12670/菩堤寺山', '菩提寺山'], // 50082-13584-i-226
]);

function variant(name: string, flag: string) {
  if (flag === '0') return '';
  // A code may replace more than one character. Never guess private-use glyphs.
  const parts = flag.replace(/^\(|\)$/g, '').split('_');
  const codes = parts.filter((s) => s !== '*');
  if (codes.length !== 1 || !/^[0-9a-f]{4,6}$/i.test(codes[0])) throw Error('Review gaiji: ' + flag);
  const char = String.fromCodePoint(parseInt(codes[0], 16));
  if (/\p{Co}/u.test(char)) return '';
  const letters = [...name];
  const start = parts.indexOf(codes[0]);
  const count = letters.length - parts.length + 1;
  if (count < 1 || !/\p{L}/u.test(char)) throw Error('Invalid gaiji: ' + flag);
  letters.splice(start, count, char);
  return letters.join('');
}

export function readNatural(path: string): Place[] {
  return table(path, natural).map((r) => {
    const tile = r.x + '/' + r.y;
    if (project([r.lon, r.lat], 15).map(Math.floor).join('/') !== tile) throw Error('Wrong tile: ' + tile);
    const ref = tile + '/' + r.name;
    const name = correctedNames.get(ref) ?? r.name;
    const readings = r.kana.split(',');
    const aliases = [variant(r.name, r.gaijiFlg), r.Aname, r.Akana, correctedAliases.get(ref) ?? ''];
    if (ref === '28435/13011/樋佐毛川')
      readings.splice(0, readings.length, 'ひさげやま'); // 47664-12495-i-4
    else if (name !== r.name) {
      aliases.push(r.name);
      if (name === '兜明神岳') readings.unshift('かぶとみょうじんだけ');
    }
    return {
      name,
      readings,
      aliases: aliases.filter(Boolean),
      areas: [],
      prefectures: [],
      longitude: r.lon,
      latitude: r.lat,
      source_ref: 'gsi-natural/15/' + tile,
      listed_elevation_m: null,
    };
  });
}

function distinct(values: string[], previous: string[] = []) {
  const seen = new Set(previous.map(searchKey));
  return values.filter((value) => {
    const k = searchKey(value);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function deduplicate(p: Place) {
  p.readings = distinct(p.readings);
  p.aliases = distinct(p.aliases, [p.name, ...p.readings]);
  p.areas = distinct(p.areas);
}

function onlyNeighbor(summit: Place, candidates: Place[]) {
  const nearby = new Set(candidates.filter((p) => distance(p, summit) < 50));
  return nearby.size === 1 ? [...nearby][0] : undefined;
}

export function merge(base: Place[], listedSummits: Place[]) {
  const summits = structuredClone(listedSummits);
  const byName = Map.groupBy(base, (p) => matchKey(p.name));
  const byReading = new Map<string, Place[]>();
  const unmatched = new Set(base);
  for (const p of base)
    for (const r of p.readings) {
      if (!byReading.has(r)) byReading.set(r, []);
      byReading.get(r)!.push(p);
    }

  for (const summit of summits) {
    const peak = peakName(summit.name);
    const names = peak === '富士山' ? [peak, '剣ヶ峯'] : [peak];
    for (const name of names)
      for (const p of byName.get(matchKey(name)) ?? []) {
        if (!unmatched.has(p) || distance(p, summit) >= 1500) continue;
        unmatched.delete(p);
        summit.readings.push(...p.readings);
        summit.aliases.push(p.name, ...p.aliases);
      }
  }
  for (const summit of summits) {
    const sameReading = byReading.get(summit.readings[0]) ?? [];
    const sameAlias = summit.aliases.flatMap((alias) => byName.get(matchKey(alias)) ?? []);
    const candidates = [...sameReading, ...sameAlias].filter((p) => unmatched.has(p));
    const neighbor = onlyNeighbor(summit, candidates);
    if (!neighbor) continue;
    unmatched.delete(neighbor);
    if (summit.aliases.includes(neighbor.name)) summit.readings.push(...neighbor.readings);
  }
  return [...summits, ...unmatched];
}

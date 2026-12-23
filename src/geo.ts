// Projection and DEM decoding adapted from Powdercrawl (Apache-2.0).
import type { PNG } from 'pngjs';

export function project([lon, lat]: [number, number], zoom: number): [number, number] {
  const n = 2 ** zoom;
  return [((lon + 180) * n) / 360, ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) * n) / 2];
}

export function elevation(point: [number, number], image: PNG | null): number | null {
  if (!image) return null;
  const [x, y] = project(point, 14).map((v) => Math.floor(v * 256) % 256);
  const rgb = image.data.readUIntBE((y * 256 + x) * 4, 3);
  if (rgb === 0x800000) return null;
  return Math.round((rgb > 0x800000 ? rgb - 0x1000000 : rgb) / 100) || 0;
}

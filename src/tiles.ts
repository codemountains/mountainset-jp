import { setTimeout as delay } from 'node:timers/promises';

import sources from '../data/source-versions.json' with { type: 'json' };

export function tileUrl(source: 'gsi-dem10b' | 'gsi-natural', tile: string) {
  return sources[source].tiles.replace('{x}/{y}', tile);
}

// One request at a time per survey. Never cache partial or throttled responses.
export function download(url: string): Promise<Buffer>;
export function download(url: string, allowMissing: true): Promise<Buffer | null>;
export async function download(url: string, allowMissing = false): Promise<Buffer | null> {
  for (let attempt = 0; ; attempt++) {
    await delay(160 * 2 ** attempt);
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(45_000) });
    if (response.status !== 200 || !response.body) {
      await response.body?.cancel();
      if (response.status === 404 && allowMissing) return null;
      if (attempt < 3 && (response.status === 429 || response.status >= 500)) continue;
      throw Error(url + ': HTTP ' + response.status);
    }
    const chunks: Uint8Array[] = [];
    let length = 0;
    for await (const chunk of response.body) {
      length += chunk.byteLength;
      if (length > 1024 * 1024) throw Error('Oversized tile: ' + url);
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
}

/**
 * Turn a car photo into a transparent PNG (background removed, trimmed to the car).
 * Runs fully in the browser with @imgly/background-removal. In production the ONNX model and
 * runtime are served by this site itself (public/imgly/, fetched + hash-verified at build time by
 * scripts/fetch-imgly.mjs); in dev they come from img.ly's CDN. Results are cached in IndexedDB per source image,
 * so each photo is processed only once per device.
 */
import { useEffect, useState } from 'react';

const DB = 'carguy-cutouts';
const STORE = 'png';
const MAX_W = 720;

function idb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function cacheGet(key: string): Promise<Blob | undefined> {
  try {
    const db = await idb();
    return await new Promise((res) => {
      const q = db.transaction(STORE).objectStore(STORE).get(key);
      q.onsuccess = () => res(q.result as Blob | undefined);
      q.onerror = () => res(undefined);
    });
  } catch {
    return undefined;
  }
}
async function cachePut(key: string, blob: Blob) {
  try {
    const db = await idb();
    db.transaction(STORE, 'readwrite').objectStore(STORE).put(blob, key);
  } catch {
    /* no IndexedDB (private mode) — just recompute next time */
  }
}

/** Short stable key for a source (URLs as-is, data URLs hashed). */
export function sourceKey(src: string): string {
  if (!src.startsWith('data:')) return 'u:' + src;
  let h = 2166136261;
  for (let i = 0; i < src.length; i += 7) h = Math.imul(h ^ src.charCodeAt(i), 16777619);
  return `d:${src.length}:${(h >>> 0).toString(36)}`;
}

/** Crop to the non-transparent bounding box (+ small margin) and cap the width. */
async function trim(png: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(png);
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(bmp, 0, 0);
  const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3] > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return png;
  const m = Math.round(Math.max(x1 - x0, y1 - y0) * 0.02);
  x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m);
  x1 = Math.min(width - 1, x1 + m); y1 = Math.min(height - 1, y1 + m);
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const s = Math.min(1, MAX_W / w);
  const out = document.createElement('canvas');
  out.width = Math.round(w * s);
  out.height = Math.round(h * s);
  out.getContext('2d')!.drawImage(c, x0, y0, w, h, 0, 0, out.width, out.height);
  return await new Promise<Blob>((res) => out.toBlob((b) => res(b ?? png), 'image/png'));
}

const inflight = new Map<string, Promise<Blob | null>>();

export function getCutout(src: string): Promise<Blob | null> {
  const key = sourceKey(src);
  if (!inflight.has(key)) {
    inflight.set(
      key,
      (async () => {
        const hit = await cacheGet(key);
        if (hit) return hit;
        const { removeBackground } = await import('@imgly/background-removal');
        const input = src.startsWith('data:') ? src : await (await fetch(src)).blob();
        const raw = await removeBackground(input, {
          model: 'isnet_fp16',
          output: { format: 'image/png' },
          ...(import.meta.env.PROD ? { publicPath: new URL('imgly/', document.baseURI).href } : {}),
        });
        const png = await trim(raw);
        await cachePut(key, png);
        return png;
      })().catch((e) => {
        console.warn('[CarGuy] background removal failed', e);
        inflight.delete(key); // allow a retry later (e.g. offline)
        return null;
      }),
    );
  }
  return inflight.get(key)!;
}

/** Object URL of the transparent cutout for `src`, or null while working / on failure. */
export function useCutout(src: string | null | undefined): { url: string | null; working: boolean } {
  const [state, setState] = useState<{ url: string | null; working: boolean }>({ url: null, working: false });
  useEffect(() => {
    if (!src) {
      setState({ url: null, working: false });
      return;
    }
    let alive = true;
    let url: string | null = null;
    setState({ url: null, working: true });
    getCutout(src).then((b) => {
      if (!alive) return;
      url = b ? URL.createObjectURL(b) : null;
      setState({ url, working: false });
    });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [src]);
  return state;
}

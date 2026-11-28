/**
 * Real stock photo of a car model, looked up on Wikipedia / Wikimedia Commons (CC-licensed).
 * Picks the article image whose file name year is closest to the car's model year, so a 2021
 * Yaris gets the current-generation car rather than an older one. Results are cached per
 * vendor|model|year in memory and in localStorage.
 */
import { useEffect, useState } from 'react';

export interface StockPhoto {
  url: string;
  /** Wikimedia Commons file page, for attribution */
  page: string;
}

const LS_KEY = 'carguy.stockPhotos.v1';
const mem = new Map<string, StockPhoto | null>();
const inflight = new Map<string, Promise<StockPhoto | null>>();

function readCache(): Record<string, StockPhoto | null> {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || '{}');
  } catch {
    return {};
  }
}
function writeCache(key: string, v: StockPhoto | null) {
  try {
    const all = readCache();
    all[key] = v;
    localStorage.setItem(LS_KEY, JSON.stringify(all));
  } catch {
    /* storage unavailable — memory cache still works */
  }
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

interface Candidate {
  title: string;
  index: number;
  thumb: string;
  file: string;
}

/** Exported for tests: choose the best article image for this car. */
export function pickPhoto(cands: Candidate[], vendor: string, model: string, year: number): Candidate | null {
  const base = norm(`${vendor} ${model}`);
  const ok = cands.filter((c) => {
    const t = norm(c.title.replace(/\(.*\)/, ''));
    return t === base && !/logo|emblem|interior|dashboard|engine|rally|race/i.test(c.file);
  });
  if (!ok.length) return null;
  const score = (c: Candidate) => {
    const y = c.file.match(/(19[5-9]\d|20[0-4]\d)/);
    const yearGap = y ? Math.abs(+y[1] - year) : 4;
    const frontBonus = /front|_f_|\bf\b/i.test(c.file) ? -0.5 : 0;
    return yearGap + frontBonus + c.index * 0.1;
  };
  return [...ok].sort((a, b) => score(a) - score(b))[0];
}

async function lookup(vendor: string, model: string, year: number): Promise<StockPhoto | null> {
  const q = encodeURIComponent(`${vendor} ${model} ${year || ''}`.trim());
  const url =
    `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrsearch=${q}` +
    `&gsrlimit=8&prop=pageimages&piprop=thumbnail|name&pithumbsize=960`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('lookup failed');
  const pages = Object.values((await r.json())?.query?.pages ?? {}) as any[];
  const cands: Candidate[] = pages
    .filter((p) => p.thumbnail?.source && p.pageimage)
    .map((p) => ({ title: p.title, index: p.index, thumb: p.thumbnail.source, file: p.pageimage }));
  const best = pickPhoto(cands, vendor, model, year);
  return best ? { url: best.thumb, page: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(best.file)}` } : null;
}

export function getStockPhoto(vendor: string, model: string, year: number): Promise<StockPhoto | null> {
  const key = `${norm(vendor)}|${norm(model)}|${year}`;
  if (mem.has(key)) return Promise.resolve(mem.get(key)!);
  const cached = readCache();
  if (key in cached) {
    mem.set(key, cached[key]);
    return Promise.resolve(cached[key]);
  }
  if (!inflight.has(key)) {
    inflight.set(
      key,
      lookup(vendor, model, year)
        .then((v) => {
          mem.set(key, v);
          writeCache(key, v);
          return v;
        })
        .catch(() => null) // offline: try again next time, don't cache the failure
        .finally(() => inflight.delete(key)),
    );
  }
  return inflight.get(key)!;
}

export function useStockPhoto(vendor?: string, model?: string, year?: number): StockPhoto | null {
  const [photo, setPhoto] = useState<StockPhoto | null>(null);
  useEffect(() => {
    let alive = true;
    setPhoto(null);
    if (vendor?.trim() && model?.trim()) getStockPhoto(vendor, model, year || 0).then((p) => alive && setPhoto(p));
    return () => {
      alive = false;
    };
  }, [vendor, model, year]);
  return photo;
}

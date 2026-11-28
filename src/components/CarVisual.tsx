import { useState } from 'react';
import type { BodyType, Car } from '../lib/types';
import { findSpec, logoUrl } from '../lib/carDb';
import { useStockPhoto } from '../lib/carPhoto';
import { useCutout } from '../lib/cutout';

type P = [number, number];

/** Side-profile outlines (front on the left), ground at y=70, wheels at x=55 / 185. */
const SHAPES: Record<BodyType, { pts: P[]; glass: [number, number]; wheel: number }> = {
  hatchback: { pts: [[12, 66], [14, 56], [40, 50], [78, 46], [104, 28], [150, 24], [196, 28], [218, 44], [226, 56], [226, 66]], glass: [3, 7], wheel: 15 },
  sedan: { pts: [[10, 66], [12, 56], [42, 50], [86, 46], [112, 30], [150, 26], [178, 30], [204, 46], [228, 50], [230, 66]], glass: [3, 7], wheel: 15 },
  wagon: { pts: [[10, 66], [12, 56], [42, 50], [84, 46], [108, 29], [150, 25], [212, 27], [224, 44], [228, 56], [228, 66]], glass: [3, 7], wheel: 15 },
  crossover: { pts: [[10, 66], [12, 52], [40, 46], [80, 42], [104, 24], [150, 20], [202, 24], [220, 40], [228, 52], [228, 66]], glass: [3, 7], wheel: 16.5 },
  suv: { pts: [[10, 66], [11, 48], [38, 42], [80, 38], [100, 18], [150, 15], [208, 17], [222, 36], [228, 48], [228, 66]], glass: [3, 7], wheel: 17.5 },
  pickup: { pts: [[8, 66], [10, 46], [40, 40], [80, 36], [100, 18], [138, 16], [148, 18], [150, 38], [230, 38], [230, 66]], glass: [3, 7], wheel: 17.5 },
  van: { pts: [[10, 66], [12, 48], [30, 38], [62, 22], [100, 13], [200, 13], [222, 17], [228, 38], [228, 66]], glass: [2, 6], wheel: 15.5 },
  mpv: { pts: [[10, 66], [12, 50], [34, 42], [70, 34], [100, 18], [196, 17], [220, 26], [228, 46], [228, 66]], glass: [3, 6], wheel: 15.5 },
  coupe: { pts: [[10, 66], [12, 58], [44, 52], [90, 48], [122, 31], [156, 29], [192, 36], [222, 50], [230, 58], [230, 66]], glass: [3, 6], wheel: 15 },
  convertible: { pts: [[10, 66], [12, 58], [44, 52], [92, 48], [112, 40], [118, 47], [190, 47], [222, 50], [230, 58], [230, 66]], glass: [3, 5], wheel: 15 },
};

/** Catmull-Rom spline through points → cubic bezier path. */
function spline(pts: P[]) {
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const t = 0.18;
    d += ` C${p1[0] + (p2[0] - p0[0]) * t},${p1[1] + (p2[1] - p0[1]) * t} ${p2[0] - (p3[0] - p1[0]) * t},${p2[1] - (p3[1] - p1[1]) * t} ${p2[0]},${p2[1]}`;
  }
  return d;
}

function bodyPath(b: BodyType) {
  const { pts, wheel } = SHAPES[b];
  const r = wheel + 5;
  const top = spline(pts);
  const [ex, ey] = pts[pts.length - 1];
  return `${top} L${ex},${ey} L${185 + r},66 A${r} ${r} 0 0 0 ${185 - r},66 L${55 + r},66 A${r} ${r} 0 0 0 ${55 - r},66 L${pts[0][0]},${pts[0][1]} Z`;
}

function glassPath(b: BodyType) {
  const { pts, glass } = SHAPES[b];
  const g = pts.slice(glass[0], glass[1] + 1);
  const cx = g.reduce((a, p) => a + p[0], 0) / g.length;
  const cy = g.reduce((a, p) => a + p[1], 0) / g.length;
  const shrunk = g.map(([x, y]) => [cx + (x - cx) * 0.88, cy + (y - cy) * 0.8 + 1.5] as P);
  return spline(shrunk) + ' Z';
}

export function bodyOf(car: Pick<Car, 'bodyType' | 'vendor' | 'model'>): BodyType {
  return car.bodyType ?? findSpec(car.vendor, car.model)?.body ?? 'hatchback';
}

export function CarSilhouette({ body, color, width = 240 }: { body: BodyType; color: string; width?: number | string }) {
  const id = `cs-${body}-${color.replace('#', '')}`;
  const { wheel } = SHAPES[body];
  return (
    <svg viewBox="0 0 240 92" width={width} style={{ display: 'block', overflow: 'visible' }} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="1" />
          <stop offset="1" stopColor={color} stopOpacity="0.72" />
        </linearGradient>
        <linearGradient id={id + 'g'} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#dfe6ff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#7f8db3" stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <ellipse cx="120" cy="86" rx="112" ry="5" fill="#000" opacity="0.28" />
      <path d={bodyPath(body)} fill={`url(#${id})`} />
      <path d={glassPath(body)} fill={`url(#${id}g)`} opacity="0.85" />
      <path d={spline(SHAPES[body].pts.slice(1, -1))} fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.2" />
      {[55, 185].map((x) => (
        <g key={x}>
          <circle cx={x} cy={66} r={wheel} fill="#14161c" />
          <circle cx={x} cy={66} r={wheel * 0.55} fill="#9aa3b5" />
          <circle cx={x} cy={66} r={wheel * 0.18} fill="#14161c" />
        </g>
      ))}
      <rect x={body === 'pickup' ? 222 : 218} y={52} width="10" height="5" rx="2.5" fill="#ff5a6a" opacity="0.9" />
      <rect x="10" y="54" width="10" height="5" rx="2.5" fill="#fff6d6" opacity="0.95" />
    </svg>
  );
}

export function BrandLogo({ vendor, size = 22 }: { vendor: string; size?: number }) {
  const [bad, setBad] = useState(false);
  const url = logoUrl(vendor);
  if (bad || !url) return null;
  return (
    <span className="brand-logo" style={{ width: size + 10, height: size + 10 }}>
      <img src={url} alt={vendor} width={size} height={size} onError={() => setBad(true)} loading="lazy" />
    </span>
  );
}

/**
 * Hero visual: your own photo or a real stock photo of the model, with the background removed
 * (transparent PNG). While the cutout is being made — or offline — the silhouette is shown;
 * if background removal fails, the plain photo is used.
 */
export function CarVisual({ car, height = 150, logo = true }: { car: Car; height?: number; logo?: boolean }) {
  const stock = useStockPhoto(car.photo ? undefined : car.vendor, car.model, car.year);
  const src = car.photo ?? stock?.url ?? null;
  const cut = useCutout(src);
  return (
    <div className="car-visual" style={{ height }}>
      {cut.url ? (
        <img className="car-cutout fade-in" src={cut.url} alt={`${car.vendor} ${car.model}`} />
      ) : src && !cut.working ? (
        <img className="car-photo" src={src} alt={`${car.vendor} ${car.model}`} />
      ) : (
        <div className={`car-sil ${cut.working ? 'working' : ''}`} title={cut.working ? 'Preparing car image…' : undefined}>
          <CarSilhouette body={bodyOf(car)} color={car.color} width="100%" />
        </div>
      )}
      {logo && (
        <div className="car-visual-logo">
          <BrandLogo vendor={car.vendor} size={18} />
        </div>
      )}
      {!car.photo && stock && (cut.url || !cut.working) && (
        <a className="car-photo-credit" href={stock.page} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
          Photo: Wikimedia Commons
        </a>
      )}
    </div>
  );
}

/** Small avatar: brand logo on the car color, initials as fallback. */
export function CarAvatar({ car, size = 38 }: { car: Car; size?: number }) {
  const [bad, setBad] = useState(false);
  const url = logoUrl(car.vendor);
  if (car.photo)
    return <img src={car.photo} alt="" className="car-avatar" style={{ width: size, height: size, objectFit: 'cover' }} />;
  return (
    <div className="car-avatar" style={{ width: size, height: size, background: '#fff', boxShadow: `inset 0 0 0 2px ${car.color}` }}>
      {!bad && url ? (
        <img src={url} alt="" style={{ width: size * 0.62, height: size * 0.62, objectFit: 'contain' }} onError={() => setBad(true)} />
      ) : (
        <span style={{ color: '#111' }}>{(car.vendor[0] ?? '') + (car.model[0] ?? '')}</span>
      )}
    </div>
  );
}

/** Resize a user photo to a small JPEG data URL (fits comfortably in local storage / cloud). */
export async function compressPhoto(file: File, max = 720): Promise<string> {
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = URL.createObjectURL(file);
  });
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(img.src);
  return c.toDataURL('image/jpeg', 0.78);
}

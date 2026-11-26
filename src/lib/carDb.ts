import type { BodyType, FuelType } from './types';

/**
 * Typical usable fuel-tank capacities (liters) for popular models.
 *
 * The tank depends on the powertrain (petrol / hybrid / plug-in…), not on the equipment
 * level, so each model can list `variants` (powertrains) with their own tank size, fuel and
 * typical official consumption, and `trims` (equipment levels sold in Israel/EU) as suggestions.
 * Values are typical for recent generations — the app always lets you override them.
 */
export interface Variant {
  name: string;
  tank: number;
  fuel: FuelType;
  /** engine displacement, cc — used to auto-match registry data */
  cc?: number;
  /** typical official combined consumption L/100km (WLTP) */
  official?: number;
  /** model years this variant applies to */
  years?: [number, number];
}

export interface ModelSpec {
  model: string;
  tank: number;
  fuel?: FuelType;
  body?: BodyType;
  variants?: Variant[];
  trims?: string[];
  /** alternative names used by registries, e.g. "MAZDA 3" */
  aka?: string[];
}

const T = {
  toyota: ['City', 'Style', 'Comfort', 'Premium', 'Executive', 'GR Sport', 'Adventure'],
  hyundai: ['Inspire', 'Prime', 'Premium', 'Supreme', 'Luxury', 'N Line'],
  kia: ['LX', 'EX', 'Urban', 'Pop', 'Premium', 'GT Line'],
  vag: ['Active', 'Ambition', 'Style', 'Sportline', 'RS', 'Comfortline', 'Highline', 'R-Line'],
  mazda: ['Comfort', 'Pure', 'Premium', 'Signature', 'Spirit'],
  generic: ['Base', 'Comfort', 'Premium', 'Luxury', 'Sport'],
};

export const CAR_DB: Record<string, ModelSpec[]> = {
  Audi: [
    { model: 'A1', tank: 40, body: 'hatchback' }, { model: 'A3', tank: 50, body: 'hatchback' }, { model: 'A4', tank: 54, body: 'sedan' },
    { model: 'A6', tank: 63, body: 'sedan' }, { model: 'Q2', tank: 50, body: 'crossover' }, { model: 'Q3', tank: 60, body: 'suv' },
    { model: 'Q5', tank: 70, body: 'suv' }, { model: 'Q7', tank: 85, body: 'suv' },
  ],
  BMW: [
    { model: '1 Series', tank: 50, body: 'hatchback' }, { model: '2 Series', tank: 50, body: 'coupe' }, { model: '3 Series', tank: 59, body: 'sedan' },
    { model: '5 Series', tank: 68, body: 'sedan' }, { model: 'X1', tank: 54, body: 'suv' }, { model: 'X3', tank: 65, body: 'suv' }, { model: 'X5', tank: 83, body: 'suv' },
  ],
  Chery: [
    { model: 'Tiggo 7 Pro', tank: 51, body: 'suv', variants: [{ name: '1.6T Petrol', tank: 51, fuel: 'petrol', cc: 1598 }, { name: '1.5 PHEV', tank: 70, fuel: 'phev', cc: 1499 }] },
    { model: 'Tiggo 8 Pro', tank: 51, body: 'suv' },
  ],
  Chevrolet: [
    { model: 'Spark', tank: 35, body: 'hatchback' }, { model: 'Cruze', tank: 52, body: 'sedan' }, { model: 'Malibu', tank: 59, body: 'sedan' },
    { model: 'Trax', tank: 53, body: 'crossover' }, { model: 'Equinox', tank: 55, body: 'suv' }, { model: 'Tahoe', tank: 91, body: 'suv' },
  ],
  Citroen: [
    { model: 'C1', tank: 35, body: 'hatchback' }, { model: 'C3', tank: 45, body: 'hatchback' }, { model: 'C4', tank: 50, body: 'hatchback' },
    { model: 'C5 Aircross', tank: 53, body: 'suv' }, { model: 'Berlingo', tank: 50, body: 'van' },
  ],
  Cupra: [{ model: 'Formentor', tank: 55, body: 'crossover' }, { model: 'Born', tank: 0, body: 'hatchback' }],
  Dacia: [{ model: 'Sandero', tank: 50, body: 'hatchback' }, { model: 'Duster', tank: 50, body: 'suv' }, { model: 'Jogger', tank: 50, body: 'mpv' }],
  Fiat: [{ model: '500', tank: 35, body: 'hatchback' }, { model: 'Panda', tank: 37, body: 'hatchback' }, { model: 'Tipo', tank: 50, body: 'sedan' }],
  Ford: [
    { model: 'Fiesta', tank: 42, body: 'hatchback' }, { model: 'Focus', tank: 52, body: 'hatchback' }, { model: 'Puma', tank: 42, body: 'crossover' },
    { model: 'Kuga', tank: 54, body: 'suv', variants: [{ name: '1.5 EcoBoost', tank: 54, fuel: 'petrol', cc: 1497 }, { name: '2.5 Hybrid', tank: 54, fuel: 'hybrid', cc: 2488 }, { name: '2.5 PHEV', tank: 45, fuel: 'phev' }] },
    { model: 'Mustang', tank: 61, body: 'coupe' }, { model: 'Ranger', tank: 80, fuel: 'diesel', body: 'pickup' }, { model: 'F-150', tank: 98, body: 'pickup' },
  ],
  Geely: [{ model: 'Coolray', tank: 45, body: 'crossover' }, { model: 'Geometry C', tank: 0, body: 'hatchback' }],
  Honda: [
    { model: 'Jazz', tank: 40, body: 'hatchback' }, { model: 'Civic', tank: 47, body: 'sedan' }, { model: 'Accord', tank: 56, body: 'sedan' },
    { model: 'HR-V', tank: 50, body: 'crossover', variants: [{ name: '1.5 Petrol', tank: 50, fuel: 'petrol', years: [2015, 2021] }, { name: '1.5 e:HEV', tank: 40, fuel: 'hybrid', years: [2021, 2030] }] },
    { model: 'CR-V', tank: 57, body: 'suv' },
  ],
  Hyundai: [
    { model: 'i10', tank: 36, body: 'hatchback', trims: T.hyundai }, { model: 'i20', tank: 40, body: 'hatchback', trims: T.hyundai },
    { model: 'i30', tank: 50, body: 'hatchback', trims: T.hyundai },
    { model: 'Elantra', tank: 47, body: 'sedan', trims: T.hyundai, variants: [{ name: '1.6 Petrol', tank: 47, fuel: 'petrol', cc: 1598 }, { name: '1.6 Hybrid', tank: 42, fuel: 'hybrid', cc: 1580 }] },
    { model: 'Ioniq', tank: 45, fuel: 'hybrid', body: 'hatchback', trims: T.hyundai, variants: [{ name: '1.6 Hybrid', tank: 45, fuel: 'hybrid', official: 4.4 }, { name: '1.6 Plug-in', tank: 43, fuel: 'phev' }] },
    { model: 'Kona', tank: 50, body: 'crossover', trims: T.hyundai, variants: [{ name: '1.0T / 1.6T Petrol', tank: 50, fuel: 'petrol' }, { name: '1.6 Hybrid', tank: 38, fuel: 'hybrid', official: 4.9 }] },
    { model: 'Bayon', tank: 40, body: 'crossover', trims: T.hyundai },
    { model: 'Tucson', tank: 54, body: 'suv', trims: T.hyundai, variants: [{ name: '1.6T / 2.0 Petrol', tank: 54, fuel: 'petrol' }, { name: '1.6T Hybrid', tank: 52, fuel: 'hybrid' }, { name: '1.6T Plug-in', tank: 42, fuel: 'phev' }] },
    { model: 'Santa Fe', tank: 67, body: 'suv', trims: T.hyundai },
  ],
  Jeep: [
    { model: 'Renegade', tank: 48, body: 'suv' }, { model: 'Compass', tank: 51, body: 'suv' }, { model: 'Wrangler', tank: 81, body: 'suv' },
    { model: 'Grand Cherokee', tank: 93, body: 'suv' },
  ],
  Kia: [
    { model: 'Picanto', tank: 35, body: 'hatchback', trims: T.kia }, { model: 'Rio', tank: 45, body: 'hatchback', trims: T.kia },
    { model: 'Stonic', tank: 45, body: 'crossover', trims: T.kia }, { model: 'Ceed', tank: 50, body: 'hatchback', trims: T.kia },
    { model: 'XCeed', tank: 50, body: 'crossover', trims: T.kia },
    { model: 'Niro', tank: 42, fuel: 'hybrid', body: 'crossover', trims: T.kia, variants: [{ name: '1.6 Hybrid (2017–21)', tank: 45, fuel: 'hybrid', years: [2016, 2021], official: 4.4 }, { name: '1.6 Hybrid (2022+)', tank: 42, fuel: 'hybrid', years: [2022, 2030], official: 4.4 }, { name: '1.6 Plug-in', tank: 43, fuel: 'phev' }] },
    { model: 'Sportage', tank: 54, body: 'suv', trims: T.kia, variants: [{ name: '1.6T Petrol', tank: 54, fuel: 'petrol' }, { name: '1.6T Hybrid', tank: 52, fuel: 'hybrid' }, { name: '1.6T Plug-in', tank: 42, fuel: 'phev' }] },
    { model: 'Sorento', tank: 67, body: 'suv', trims: T.kia },
  ],
  Lexus: [
    { model: 'CT', tank: 45, fuel: 'hybrid', body: 'hatchback' }, { model: 'UX', tank: 43, fuel: 'hybrid', body: 'crossover' },
    { model: 'NX', tank: 55, fuel: 'hybrid', body: 'suv' }, { model: 'RX', tank: 65, fuel: 'hybrid', body: 'suv' },
  ],
  Mazda: [
    { model: 'Mazda2', tank: 44, body: 'hatchback', trims: T.mazda, aka: ['2'] }, { model: 'Mazda3', tank: 51, body: 'hatchback', trims: T.mazda, aka: ['3'] },
    { model: 'Mazda6', tank: 62, body: 'sedan', trims: T.mazda, aka: ['6'] }, { model: 'CX-3', tank: 48, body: 'crossover', trims: T.mazda },
    { model: 'CX-30', tank: 51, body: 'crossover', trims: T.mazda }, { model: 'CX-5', tank: 56, body: 'suv', trims: T.mazda }, { model: 'MX-5', tank: 45, body: 'convertible' },
  ],
  'Mercedes-Benz': [
    { model: 'A-Class', tank: 43, body: 'hatchback' }, { model: 'C-Class', tank: 66, body: 'sedan' }, { model: 'E-Class', tank: 66, body: 'sedan' },
    { model: 'GLA', tank: 43, body: 'crossover' }, { model: 'GLC', tank: 62, body: 'suv' }, { model: 'GLE', tank: 85, body: 'suv' },
  ],
  MG: [{ model: 'ZS', tank: 45, body: 'crossover' }, { model: 'HS', tank: 55, body: 'suv' }, { model: 'MG3', tank: 36, body: 'hatchback' }],
  Mini: [{ model: 'Cooper', tank: 44, body: 'hatchback' }, { model: 'Countryman', tank: 51, body: 'crossover' }],
  Mitsubishi: [
    { model: 'Space Star', tank: 35, body: 'hatchback' }, { model: 'Attrage', tank: 42, body: 'sedan' }, { model: 'ASX', tank: 63, body: 'crossover' },
    { model: 'Eclipse Cross', tank: 63, body: 'crossover', variants: [{ name: '1.5T Petrol', tank: 63, fuel: 'petrol' }, { name: '2.4 PHEV', tank: 43, fuel: 'phev' }] },
    { model: 'Outlander', tank: 63, body: 'suv', variants: [{ name: '2.0 / 2.5 Petrol', tank: 63, fuel: 'petrol' }, { name: 'PHEV (2013–21)', tank: 45, fuel: 'phev', years: [2013, 2021] }, { name: 'PHEV (2022+)', tank: 56, fuel: 'phev', years: [2022, 2030] }] },
    { model: 'L200', tank: 75, fuel: 'diesel', body: 'pickup' },
  ],
  Nissan: [
    { model: 'Micra', tank: 41, body: 'hatchback' }, { model: 'Note', tank: 41, body: 'hatchback' }, { model: 'Juke', tank: 46, body: 'crossover' },
    { model: 'Sentra', tank: 47, body: 'sedan' }, { model: 'Qashqai', tank: 55, body: 'suv' }, { model: 'X-Trail', tank: 55, body: 'suv' },
  ],
  Opel: [{ model: 'Corsa', tank: 44, body: 'hatchback' }, { model: 'Astra', tank: 52, body: 'hatchback' }, { model: 'Mokka', tank: 44, body: 'crossover' }, { model: 'Grandland', tank: 53, body: 'suv' }],
  Peugeot: [
    { model: '108', tank: 35, body: 'hatchback' }, { model: '208', tank: 44, body: 'hatchback' }, { model: '308', tank: 52, body: 'hatchback' },
    { model: '2008', tank: 44, body: 'crossover' }, { model: '3008', tank: 53, body: 'suv' }, { model: '5008', tank: 56, body: 'suv' },
  ],
  Renault: [
    { model: 'Clio', tank: 42, body: 'hatchback' }, { model: 'Megane', tank: 50, body: 'hatchback' }, { model: 'Captur', tank: 48, body: 'crossover' },
    { model: 'Kadjar', tank: 55, body: 'suv' }, { model: 'Arkana', tank: 50, body: 'crossover' },
  ],
  Seat: [{ model: 'Ibiza', tank: 40, body: 'hatchback', trims: T.vag }, { model: 'Arona', tank: 40, body: 'crossover', trims: T.vag }, { model: 'Leon', tank: 50, body: 'hatchback', trims: T.vag }, { model: 'Ateca', tank: 50, body: 'suv', trims: T.vag }],
  Skoda: [
    { model: 'Fabia', tank: 40, body: 'hatchback', trims: T.vag }, { model: 'Scala', tank: 50, body: 'hatchback', trims: T.vag },
    { model: 'Octavia', tank: 50, body: 'sedan', trims: T.vag, variants: [{ name: '1.0 / 1.5 TSI', tank: 50, fuel: 'petrol' }, { name: '1.0 / 1.5 e-TSI (mild hybrid)', tank: 45, fuel: 'petrol' }, { name: '1.4 iV Plug-in', tank: 40, fuel: 'phev' }] },
    { model: 'Superb', tank: 66, body: 'sedan', trims: T.vag }, { model: 'Kamiq', tank: 50, body: 'crossover', trims: T.vag },
    { model: 'Karoq', tank: 50, body: 'suv', trims: T.vag }, { model: 'Kodiaq', tank: 58, body: 'suv', trims: T.vag },
  ],
  Subaru: [{ model: 'Impreza', tank: 50, body: 'hatchback' }, { model: 'XV / Crosstrek', tank: 63, body: 'crossover', aka: ['XV', 'CROSSTREK'] }, { model: 'Forester', tank: 63, body: 'suv' }, { model: 'Outback', tank: 63, body: 'wagon' }],
  Suzuki: [
    { model: 'Swift', tank: 37, body: 'hatchback', variants: [{ name: '1.2 Petrol', tank: 37, fuel: 'petrol' }, { name: '1.2 Hybrid (SHVS)', tank: 37, fuel: 'hybrid' }] },
    { model: 'Baleno', tank: 37, body: 'hatchback' }, { model: 'Ignis', tank: 32, body: 'crossover' }, { model: 'Celerio', tank: 32, body: 'hatchback' },
    { model: 'Vitara', tank: 47, body: 'suv' }, { model: 'S-Cross', tank: 47, body: 'crossover', aka: ['SX4'] }, { model: 'Jimny', tank: 40, body: 'suv' },
  ],
  Tesla: [{ model: 'Model 3', tank: 0, body: 'sedan' }, { model: 'Model Y', tank: 0, body: 'suv' }],
  Toyota: [
    { model: 'Aygo', tank: 35, body: 'hatchback', trims: T.toyota },
    {
      model: 'Yaris', tank: 40, body: 'hatchback', trims: T.toyota,
      variants: [
        { name: '1.5 Petrol', tank: 40, fuel: 'petrol', cc: 1490, official: 5.4, years: [2020, 2030] },
        { name: '1.5 Hybrid', tank: 36, fuel: 'hybrid', cc: 1490, official: 3.8, years: [2020, 2030] },
        { name: '1.33 / 1.5 Petrol (2011–19)', tank: 42, fuel: 'petrol', years: [2011, 2019] },
        { name: '1.5 Hybrid (2012–19)', tank: 36, fuel: 'hybrid', cc: 1497, official: 4.0, years: [2012, 2019] },
      ],
    },
    {
      model: 'Yaris Cross', tank: 36, body: 'crossover', trims: T.toyota,
      variants: [{ name: '1.5 Hybrid', tank: 36, fuel: 'hybrid', official: 4.6 }, { name: '1.5 Petrol', tank: 42, fuel: 'petrol', official: 5.8 }],
    },
    {
      model: 'Corolla', tank: 50, body: 'sedan', trims: T.toyota,
      variants: [
        { name: '1.8 Hybrid', tank: 43, fuel: 'hybrid', cc: 1798, official: 4.5 },
        { name: '2.0 Hybrid', tank: 43, fuel: 'hybrid', cc: 1987, official: 4.9 },
        { name: '1.6 Petrol', tank: 50, fuel: 'petrol', cc: 1598, official: 6.4 },
      ],
    },
    {
      model: 'Corolla Cross', tank: 47, body: 'suv', trims: T.toyota,
      variants: [{ name: '1.8 / 2.0 Hybrid', tank: 36, fuel: 'hybrid', official: 5.0 }, { name: '2.0 Petrol', tank: 47, fuel: 'petrol' }],
    },
    { model: 'Prius', tank: 43, fuel: 'hybrid', body: 'hatchback', trims: T.toyota, variants: [{ name: '1.8 Hybrid', tank: 43, fuel: 'hybrid', official: 4.1 }, { name: 'Plug-in', tank: 43, fuel: 'phev' }] },
    {
      model: 'C-HR', tank: 43, fuel: 'hybrid', body: 'crossover', trims: T.toyota,
      variants: [{ name: '1.8 Hybrid', tank: 43, fuel: 'hybrid', official: 4.9 }, { name: '2.0 Hybrid', tank: 43, fuel: 'hybrid' }, { name: '1.2T Petrol', tank: 50, fuel: 'petrol' }],
    },
    { model: 'Camry', tank: 50, body: 'sedan', trims: T.toyota, variants: [{ name: '2.5 Hybrid', tank: 50, fuel: 'hybrid', official: 5.0 }, { name: '2.5 Petrol', tank: 60, fuel: 'petrol' }] },
    {
      model: 'RAV4', tank: 55, body: 'suv', trims: T.toyota,
      variants: [{ name: '2.5 Hybrid', tank: 55, fuel: 'hybrid', official: 5.7 }, { name: '2.0 Petrol', tank: 55, fuel: 'petrol' }, { name: '2.5 Plug-in', tank: 55, fuel: 'phev' }],
    },
    { model: 'Highlander', tank: 65, body: 'suv', trims: T.toyota },
    { model: 'Hilux', tank: 80, fuel: 'diesel', body: 'pickup' },
    { model: 'Land Cruiser', tank: 80, fuel: 'diesel', body: 'suv' },
  ],
  Volkswagen: [
    { model: 'Up!', tank: 35, body: 'hatchback', trims: T.vag }, { model: 'Polo', tank: 40, body: 'hatchback', trims: T.vag },
    { model: 'Golf', tank: 50, body: 'hatchback', trims: T.vag }, { model: 'Jetta', tank: 50, body: 'sedan', trims: T.vag },
    { model: 'Passat', tank: 66, body: 'sedan', trims: T.vag }, { model: 'T-Roc', tank: 50, body: 'crossover', trims: T.vag },
    { model: 'Tiguan', tank: 58, body: 'suv', trims: T.vag }, { model: 'Touareg', tank: 90, body: 'suv', trims: T.vag },
  ],
  Volvo: [{ model: 'XC40', tank: 54, body: 'suv' }, { model: 'XC60', tank: 71, body: 'suv' }, { model: 'XC90', tank: 71, body: 'suv' }, { model: 'S60', tank: 60, body: 'sedan' }],
};

export const VENDORS = Object.keys(CAR_DB).sort();

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export function findVendor(vendor: string): string | undefined {
  return Object.keys(CAR_DB).find((k) => key(k) === key(vendor));
}

export function findSpec(vendor: string, model: string): ModelSpec | undefined {
  const v = findVendor(vendor);
  if (!v) return;
  const m = key(model);
  if (!m) return;
  const list = CAR_DB[v];
  return (
    list.find((s) => key(s.model) === m || s.aka?.some((a) => key(a) === m)) ??
    // registry names like "YARIS CROSS HEV" → longest model name that prefixes it
    [...list].sort((a, b) => b.model.length - a.model.length).find((s) => m.startsWith(key(s.model)) || key(s.model).startsWith(m))
  );
}

/** Variants valid for a model year (all of them when none match the year). */
export function variantsFor(spec: ModelSpec | undefined, year?: number): Variant[] {
  if (!spec?.variants) return [];
  const byYear = spec.variants.filter((v) => !v.years || !year || (year >= v.years[0] && year <= v.years[1]));
  return byYear.length ? byYear : spec.variants;
}

/** Pick the best variant for registry facts (fuel + engine size). */
export function matchVariant(spec: ModelSpec | undefined, year: number, fuel: FuelType, cc?: number): Variant | undefined {
  const list = variantsFor(spec, year);
  const sameFuel = list.filter((v) => v.fuel === fuel);
  const pool = sameFuel.length ? sameFuel : list;
  if (cc) {
    const exact = pool.find((v) => v.cc && Math.abs(v.cc - cc) < 60);
    if (exact) return exact;
  }
  return sameFuel[0];
}

export const CAR_COLORS = ['#8b7bff', '#22d3ee', '#f5b84b', '#34d399', '#f472b6', '#60a5fa', '#e5e7eb', '#fb7185', '#1f2937', '#b91c1c'];

/** Slug for the open car-logos dataset */
export function logoUrl(vendor: string) {
  const slug = vendor.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
  return slug ? `https://cdn.jsdelivr.net/gh/filippofilip95/car-logos-dataset@master/logos/optimized/${slug}.png` : '';
}

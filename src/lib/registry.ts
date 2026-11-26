/**
 * Israeli vehicle registry lookup (Ministry of Transport open data on data.gov.il).
 * Plate → manufacturer, commercial model, year, trim, fuel, color, last test, license validity;
 * then the model catalogue → engine size, horse power, body, WLTP CO2 (→ official L/100km).
 */
import type { BodyType, FuelType, RegistryInfo } from './types';
import { findSpec, findVendor, matchVariant, type Variant } from './carDb';

const API = 'https://data.gov.il/api/3/action/datastore_search';
const VEHICLES = '053cea08-09bc-40ec-8f7a-156f0677aff3';
const MODELS = '142afde2-6228-49f9-8a29-9b6c3a0cbe40';

const MAKERS: [RegExp, string][] = [
  [/טויוטה/, 'Toyota'], [/יונדאי/, 'Hyundai'], [/קיה/, 'Kia'], [/מאזדה/, 'Mazda'], [/סקודה/, 'Skoda'],
  [/פולקסווגן|פולקסוואגן/, 'Volkswagen'], [/סיאט/, 'Seat'], [/קופרה/, 'Cupra'], [/שברולט/, 'Chevrolet'], [/ניסאן/, 'Nissan'],
  [/מיצובישי/, 'Mitsubishi'], [/סוזוקי/, 'Suzuki'], [/הונדה/, 'Honda'], [/רנו/, 'Renault'], [/פיג'?ו/, 'Peugeot'],
  [/סיטרואן/, 'Citroen'], [/אופל/, 'Opel'], [/פורד/, 'Ford'], [/ב\.?\s?מ\.?\s?ו|במוו|ב מ וו/, 'BMW'], [/מרצדס/, 'Mercedes-Benz'],
  [/אאודי|אודי/, 'Audi'], [/וולוו/, 'Volvo'], [/לקסוס/, 'Lexus'], [/סובארו/, 'Subaru'], [/דאצ'?יה/, 'Dacia'], [/פיאט/, 'Fiat'],
  [/ג'?יפ/, 'Jeep'], [/מיני/, 'Mini'], [/אם\.?\s?ג'?י/, 'MG'], [/צ'?רי/, 'Chery'], [/טסלה/, 'Tesla'], [/ג'?ילי/, 'Geely'],
  [/בי\.?\s?ווי\.?\s?די|BYD/i, 'BYD'], [/לינק/, 'Lynk & Co'], [/פורשה/, 'Porsche'], [/לנד רובר|ריינג/, 'Land Rover'],
  [/אלפא/, 'Alfa Romeo'], [/ג'?נסיס/, 'Genesis'], [/דונגפנג/, 'Dongfeng'], [/גרייט וול|האוואל/, 'Haval'], [/סאנגיונג|קג"?מ/, 'SsangYong'],
];

const titleCase = (s: string) =>
  s
    .toLowerCase()
    .replace(/(^|[\s-])([a-z])/g, (_m, p, c) => p + c.toUpperCase())
    .replace(/\bI(\d)/g, 'i$1');

function mapFuel(fuelHe: string, tech?: string): FuelType {
  const f = fuelHe || '';
  if (/פלאג|נטען/.test(tech ?? '') || /פלאג/.test(f)) return 'phev';
  if (/חשמל\/בנזין|בנזין\/חשמל|היבריד/.test(f) || /היברידית/.test(tech ?? '')) return 'hybrid';
  if (/דיזל|סולר/.test(f)) return 'diesel';
  if (/גפ"?מ|גז/.test(f)) return 'lpg';
  return 'petrol';
}

function mapBody(he?: string): BodyType | undefined {
  if (!he) return;
  if (/הצ'?בק|האצ'?בק/.test(he)) return 'hatchback';
  if (/סדאן|סדן/.test(he)) return 'sedan';
  if (/סטיישן/.test(he)) return 'wagon';
  if (/פנאי|שטח|ג'?יפ/.test(he)) return 'suv';
  if (/קרוסאובר/.test(he)) return 'crossover';
  if (/טנדר|משא|פיקאפ/.test(he)) return 'pickup';
  if (/מיניוואן|רב.?תכליתי|ואן|מסחרית/.test(he)) return 'van';
  if (/קופה/.test(he)) return 'coupe';
  if (/קבריולט|גג נפתח/.test(he)) return 'convertible';
  return undefined;
}

export interface PlateResult {
  plate: string;
  vendor: string;
  model: string;
  year: number;
  trim?: string;
  fuelType: FuelType;
  bodyType?: BodyType;
  variant?: Variant;
  tankLiters?: number;
  officialRate?: number;
  registry: RegistryInfo;
}

async function query(resource: string, filters: Record<string, unknown>) {
  const url = `${API}?resource_id=${resource}&limit=5&filters=${encodeURIComponent(JSON.stringify(filters))}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Registry unavailable (${res.status})`);
  const j = await res.json();
  if (!j.success) throw new Error('Registry query failed');
  return j.result.records as Record<string, any>[];
}

export const normalizePlate = (s: string) => s.replace(/\D/g, '');

export async function lookupPlate(input: string): Promise<PlateResult> {
  const plate = normalizePlate(input);
  if (plate.length < 5 || plate.length > 8) throw new Error('Israeli plates have 7 or 8 digits');
  const [v] = await query(VEHICLES, { mispar_rechev: Number(plate) });
  if (!v) throw new Error('No vehicle found for this plate in the Ministry of Transport registry');

  let m: Record<string, any> | undefined;
  try {
    [m] = await query(MODELS, { tozeret_cd: v.tozeret_cd, degem_cd: v.degem_cd, shnat_yitzur: v.shnat_yitzur, sug_degem: v.sug_degem });
  } catch {
    /* model catalogue is optional */
  }

  const makerHe: string = m?.tozar || v.tozeret_nm || '';
  const vendor = MAKERS.find(([re]) => re.test(makerHe))?.[1] ?? titleCase(String(v.tozeret_nm || '').split(' ')[0]);
  const rawModel = String(v.kinuy_mishari || m?.kinuy_mishari || v.degem_nm || '').trim();
  const spec = findSpec(vendor, rawModel);
  const model = spec?.model ?? titleCase(rawModel);
  const year = Number(v.shnat_yitzur);
  const fuelType = mapFuel(v.sug_delek_nm || m?.delek_nm, m?.technologiat_hanaa_nm);
  const cc = m?.nefah_manoa ? Number(m.nefah_manoa) : undefined;
  const variant = matchVariant(spec, year, fuelType, cc);
  // WLTP CO2 g/km → L/100km (≈ 23.2 g per 0.01 L petrol, 26.4 diesel)
  const co2 = m?.CO2_WLTP ? Number(m.CO2_WLTP) : undefined;
  const officialRate = co2 ? Math.round((co2 / (fuelType === 'diesel' ? 26.4 : 23.2)) * 10) / 10 : variant?.official;

  return {
    plate,
    vendor: findVendor(vendor) ?? vendor,
    model,
    year,
    trim: v.ramat_gimur ? titleCase(String(v.ramat_gimur)) : undefined,
    fuelType,
    bodyType: mapBody(m?.merkav) ?? spec?.body,
    variant,
    tankLiters: variant?.tank ?? spec?.tank,
    officialRate,
    registry: {
      manufacturerHe: v.tozeret_nm,
      modelCode: v.degem_nm,
      color: v.tzeva_rechev,
      tires: v.zmig_kidmi,
      engineCode: v.degem_manoa,
      ownershipHe: v.baalut,
      onRoad: v.moed_aliya_lakvish,
      lastTest: v.mivchan_acharon_dt,
      licenseValidUntil: v.tokef_dt,
      engineCc: cc,
      hp: m?.koah_sus ? Number(m.koah_sus) : undefined,
      drive: m?.hanaa_nm,
      bodyHe: m?.merkav,
      co2Wltp: co2,
      greenIndex: m?.madad_yarok ? Number(m.madad_yarok) : undefined,
      safetyScore: m?.ramat_eivzur_betihuty != null ? Number(m.ramat_eivzur_betihuty) : undefined,
      fetchedAt: Date.now(),
    },
  };
}

/** Israeli plate formatting: 12-345-67 / 123-45-678 */
export function formatPlate(p?: string) {
  const d = normalizePlate(p ?? '');
  if (d.length === 7) return `${d.slice(0, 2)}-${d.slice(2, 5)}-${d.slice(5)}`;
  if (d.length === 8) return `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
  return d;
}

/** "2021-3" → "2021-03-01" */
export function onRoadDate(s?: string) {
  const m = s?.match(/^(\d{4})-(\d{1,2})/);
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-01` : undefined;
}

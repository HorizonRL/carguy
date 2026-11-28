import { useMemo, useRef, useState } from 'react';
import { Camera, Check, Loader2, Search, Sparkles, X } from 'lucide-react';
import { Callout, Field, Modal, Segmented } from './ui';
import { CarSilhouette, compressPhoto } from './CarVisual';
import { useStockPhoto } from '../lib/carPhoto';
import { CAR_COLORS, CAR_DB, VENDORS, findSpec, variantsFor } from '../lib/carDb';
import { formatPlate, lookupPlate, onRoadDate, type PlateResult } from '../lib/registry';
import { actions, toast, today, uid } from '../lib/store';
import { cons, consUnit, fmtDate, num } from '../lib/format';
import { useSettings } from '../lib/hooks';
import type { BodyType, Car, FuelType, Ownership, RegistryInfo } from '../lib/types';

const BODIES: { value: BodyType; label: string }[] = [
  { value: 'hatchback', label: 'Hatchback' }, { value: 'sedan', label: 'Sedan' }, { value: 'wagon', label: 'Wagon' },
  { value: 'crossover', label: 'Crossover' }, { value: 'suv', label: 'SUV' }, { value: 'pickup', label: 'Pickup' },
  { value: 'mpv', label: 'MPV' }, { value: 'van', label: 'Van' }, { value: 'coupe', label: 'Coupe' }, { value: 'convertible', label: 'Convertible' },
];

/** Hebrew registry color → swatch */
function colorFromHe(he?: string): string | undefined {
  if (!he) return;
  if (/לבן|שנהב|פנינה/.test(he)) return '#e5e7eb';
  if (/שחור/.test(he)) return '#1f2937';
  if (/אדום|בורדו/.test(he)) return '#b91c1c';
  if (/כחול|תכלת/.test(he)) return '#60a5fa';
  if (/ירוק|טורקיז/.test(he)) return '#34d399';
  if (/צהוב|זהב|כתום|בז'/.test(he)) return '#f5b84b';
  if (/כסף|כסוף|אפור/.test(he)) return '#94a3b8';
  return undefined;
}

export function CarForm({ car, onClose }: { car?: Car; onClose: () => void }) {
  const settings = useSettings();
  const [plate, setPlate] = useState(car?.plate ? formatPlate(car.plate) : '');
  const [looking, setLooking] = useState(false);
  const [lookErr, setLookErr] = useState<string | null>(null);
  const [found, setFound] = useState<PlateResult | null>(null);
  const [registry, setRegistry] = useState<RegistryInfo | undefined>(car?.registry);

  const [vendor, setVendor] = useState(car?.vendor ?? '');
  const [model, setModel] = useState(car?.model ?? '');
  const [year, setYear] = useState(String(car?.year ?? new Date().getFullYear()));
  const [trim, setTrim] = useState(car?.trim ?? '');
  const [variant, setVariant] = useState(car?.variant ?? '');
  const [nickname, setNickname] = useState(car?.nickname ?? '');
  const [fuelType, setFuelType] = useState<FuelType>(car?.fuelType ?? 'petrol');
  const [body, setBody] = useState<BodyType | ''>(car?.bodyType ?? '');
  const [tank, setTank] = useState(car ? String(car.tankLiters) : '');
  const [tankTouched, setTankTouched] = useState(!!car);
  const [official, setOfficial] = useState<number | undefined>(car?.officialRate);
  const [ownership, setOwnership] = useState<Ownership>(car?.ownership ?? 'owned');
  const [acqDate, setAcqDate] = useState(car?.acquiredDate ?? '');
  const [acqOdo, setAcqOdo] = useState(car?.acquiredOdometer != null ? String(car.acquiredOdometer) : '');
  const [odo, setOdo] = useState(String(car?.initialOdometer ?? ''));
  const [color, setColor] = useState(car?.color ?? CAR_COLORS[0]);
  const [photo, setPhoto] = useState<string | undefined>(car?.photo);
  const stock = useStockPhoto(vendor, model, Number(year) || 0);
  const foundStock = useStockPhoto(found?.vendor, found?.model, found?.year);
  const [interval, setIntervalKm] = useState(String(car?.maintenance[0]?.intervalKm ?? 15000));
  const [lastService, setLastService] = useState(String(car?.maintenance[0]?.lastResetOdometer ?? ''));
  const fileRef = useRef<HTMLInputElement>(null);

  const models = useMemo(() => {
    const v = VENDORS.find((x) => x.toLowerCase() === vendor.trim().toLowerCase());
    return v ? CAR_DB[v] : [];
  }, [vendor]);
  const spec = findSpec(vendor, model);
  const variants = variantsFor(spec, +year);
  const trims = spec?.trims ?? ['Base', 'Comfort', 'Style', 'Premium', 'Luxury', 'Sport'];

  const applyVariant = (name: string) => {
    setVariant(name);
    const v = variants.find((x) => x.name === name);
    if (!v) return;
    setTank(String(v.tank));
    setTankTouched(false);
    setFuelType(v.fuel);
    if (v.official && !registry?.co2Wltp) setOfficial(v.official);
  };

  const onModel = (m: string) => {
    setModel(m);
    const s = findSpec(vendor, m);
    if (s) {
      const vs = variantsFor(s, +year);
      if (!tankTouched) setTank(String(vs[0]?.tank ?? s.tank));
      if (vs[0]) {
        setVariant(vs[0].name);
        setFuelType(vs[0].fuel);
        setOfficial(vs[0].official);
      } else if (s.fuel) setFuelType(s.fuel);
      if (!body && s.body) setBody(s.body);
    }
  };

  const lookup = async () => {
    setLooking(true);
    setLookErr(null);
    setFound(null);
    try {
      const r = await lookupPlate(plate);
      setFound(r);
      setRegistry(r.registry);
      setPlate(formatPlate(r.plate));
      setVendor(r.vendor);
      setModel(r.model);
      setYear(String(r.year));
      if (r.trim) setTrim(r.trim);
      setFuelType(r.fuelType);
      if (r.bodyType) setBody(r.bodyType);
      if (r.variant) setVariant(r.variant.name);
      if (r.tankLiters) {
        setTank(String(r.tankLiters));
        setTankTouched(false);
      }
      setOfficial(r.officialRate);
      const c = colorFromHe(r.registry.color);
      if (c) setColor(c);
      if (!acqDate && r.registry.onRoad && ownership === 'owned') setAcqDate(onRoadDate(r.registry.onRoad) ?? '');
    } catch (e: any) {
      setLookErr(e.message);
    } finally {
      setLooking(false);
    }
  };

  const valid = vendor.trim() && model.trim() && +year > 1950 && +tank > 0;

  const save = () => {
    if (!valid) return;
    const initialOdometer = Math.max(0, +odo || 0);
    const intervalKm = Math.max(500, +interval || 15000);
    const next: Car = {
      id: car?.id ?? uid(),
      vendor: vendor.trim(),
      model: model.trim(),
      year: +year,
      trim: trim.trim() || undefined,
      variant: variant || undefined,
      nickname: nickname.trim() || undefined,
      plate: plate.replace(/\D/g, '') || undefined,
      bodyType: body || undefined,
      fuelType,
      tankLiters: +tank,
      officialRate: official,
      initialOdometer,
      acquiredOdometer: acqOdo === '' ? undefined : +acqOdo,
      acquiredDate: acqDate || undefined,
      ownership,
      color,
      photo,
      registry,
      createdAt: car?.createdAt ?? Date.now(),
      sheet: car?.sheet,
      maintenance: car?.maintenance.length
        ? car.maintenance.map((m, i) =>
            i === 0 ? { ...m, intervalKm, lastResetOdometer: lastService === '' ? m.lastResetOdometer : +lastService } : m,
          )
        : [
            {
              id: uid(),
              name: 'Periodic service',
              intervalKm,
              lastResetOdometer: lastService === '' ? initialOdometer : +lastService,
              lastResetDate: today(),
              alertBeforeKm: Math.round(intervalKm * 0.1),
              history: [],
            },
          ],
    };
    actions.saveCar(next);
    if (!car) actions.setActiveCar(next.id);
    toast(car ? 'Car updated' : `${next.vendor} ${next.model} added to your garage`);
    onClose();
  };

  return (
    <Modal
      wide
      title={car ? 'Edit car' : 'Register a car'}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={!valid} onClick={save}>
            <Check size={16} /> {car ? 'Save' : 'Add car'}
          </button>
        </>
      }
    >
      {/* plate lookup */}
      <div className="plate-box">
        <div className="row" style={{ gap: 10, alignItems: 'stretch', flexWrap: 'wrap' }}>
          <div className="il-plate">
            <div className="il-flag"><span>IL</span></div>
            <input
              value={plate}
              onChange={(e) => setPlate(e.target.value.replace(/[^\d-]/g, '').slice(0, 10))}
              onKeyDown={(e) => e.key === 'Enter' && plate && lookup()}
              placeholder="12-345-67"
              inputMode="numeric"
              aria-label="License plate"
            />
          </div>
          <button className="btn grad" onClick={lookup} disabled={looking || plate.replace(/\D/g, '').length < 7}>
            {looking ? <Loader2 size={16} className="spin" /> : <Search size={16} />} Find my car
          </button>
        </div>
        <div className="xs faint" style={{ marginTop: 8 }}>
          Optional — fills everything from the Israeli Ministry of Transport registry (data.gov.il). Or enter the details manually below.
        </div>
        {lookErr && <div style={{ marginTop: 10 }}><Callout tone="bad">{lookErr}</Callout></div>}
        {found && (
          <div className="found fade-in">
            <div style={{ width: 150, flex: 'none' }}>
              {foundStock ? (
                <img src={foundStock.url} alt="" style={{ width: '100%', height: 92, objectFit: 'cover', borderRadius: 12, display: 'block' }} />
              ) : (
                <CarSilhouette body={found.bodyType ?? 'hatchback'} color={color} width="100%" />
              )}
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="h2">{found.vendor} {found.model} {found.trim ?? ''} · {found.year}</div>
              <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
                {found.registry.engineCc && <span className="badge neutral">{num(found.registry.engineCc)} cc</span>}
                {found.registry.hp && <span className="badge neutral">{found.registry.hp} hp</span>}
                <span className="badge neutral">{found.fuelType}</span>
                {found.registry.color && <span className="badge neutral">{found.registry.color}</span>}
                {found.officialRate && <span className="badge info">WLTP {cons(found.officialRate, settings)} {consUnit(settings)}</span>}
                {found.tankLiters && <span className="badge ok">Tank {found.tankLiters} L</span>}
                {found.registry.licenseValidUntil && <span className="badge warn">License until {fmtDate(found.registry.licenseValidUntil)}</span>}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="grid g-2">
        <Field label="Vendor">
          <input className="input" list="vendors" value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="e.g. Toyota" />
          <datalist id="vendors">{VENDORS.map((v) => <option key={v} value={v} />)}</datalist>
        </Field>
        <Field label="Model">
          <input className="input" list="models" value={model} onChange={(e) => onModel(e.target.value)} placeholder="e.g. Yaris" />
          <datalist id="models">{models.map((m) => <option key={m.model} value={m.model} />)}</datalist>
        </Field>
        <Field label="Year">
          <input className="input" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))} />
        </Field>
        <Field label="Trim level" hint="Equipment level, e.g. Style">
          <input className="input" list="trims" value={trim} onChange={(e) => setTrim(e.target.value)} placeholder="Style" />
          <datalist id="trims">{trims.map((t) => <option key={t} value={t} />)}</datalist>
        </Field>
      </div>

      {variants.length > 0 && (
        <Field label="Version / powertrain" hint="Sets the tank size, fuel and the official consumption your real figures are compared against">
          <div className="variant-grid">
            {variants.map((v) => (
              <button key={v.name} className={`variant ${variant === v.name ? 'on' : ''}`} onClick={() => applyVariant(v.name)}>
                <b>{v.name}</b>
                <span>{v.tank} L tank · {v.fuel}{v.official ? ` · ${cons(v.official, settings)} ${consUnit(settings)}` : ''}</span>
              </button>
            ))}
          </div>
        </Field>
      )}

      <div className="grid g-2">
        <Field label="Fuel">
          <Segmented<FuelType>
            value={fuelType}
            onChange={setFuelType}
            options={[
              { value: 'petrol', label: 'Petrol' },
              { value: 'diesel', label: 'Diesel' },
              { value: 'hybrid', label: 'Hybrid' },
              { value: 'phev', label: 'Plug-in' },
              { value: 'lpg', label: 'LPG' },
            ]}
          />
        </Field>
        <Field
          label="Tank capacity"
          hint={
            spec ? (
              <span className="row" style={{ gap: 5 }}>
                <Sparkles size={12} color="var(--accent-1)" /> From the model DB for {spec.model}{variant ? ` ${variant}` : ''} — adjust if needed
              </span>
            ) : 'Used to validate fills, detect missed logs and estimate range'
          }
        >
          <div className="input-affix">
            <input className="input" inputMode="decimal" value={tank} onChange={(e) => { setTank(e.target.value); setTankTouched(true); }} placeholder="50" />
            <span className="affix">L</span>
          </div>
        </Field>
        <Field label="Body">
          <select className="select input" value={body} onChange={(e) => setBody(e.target.value as BodyType)}>
            <option value="">Auto</option>
            {BODIES.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
          </select>
        </Field>
        <Field label="Nickname (optional)">
          <input className="input" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="The daily" />
        </Field>
      </div>

      <Field label="This car is">
        <Segmented<Ownership>
          value={ownership}
          onChange={setOwnership}
          options={[{ value: 'owned', label: 'Mine (owned)' }, { value: 'rental', label: 'A rental' }, { value: 'leased', label: 'Leased' }]}
        />
      </Field>

      <div className="section-title">Odometer</div>
      <div className="grid g-3">
        <Field label={ownership === 'owned' ? 'Odometer when you got it' : 'Odometer at pick-up'} hint="First reading — 0 for a new car">
          <div className="input-affix">
            <input className="input" inputMode="numeric" value={acqOdo} onChange={(e) => setAcqOdo(e.target.value.replace(/\D/g, ''))} placeholder="0" />
            <span className="affix">km</span>
          </div>
        </Field>
        <Field label="Date you got it">
          <input className="input" type="date" value={acqDate} max={today()} onChange={(e) => setAcqDate(e.target.value)} />
        </Field>
        <Field label="Odometer now" hint="When you start logging here">
          <div className="input-affix">
            <input className="input" inputMode="numeric" value={odo} onChange={(e) => setOdo(e.target.value.replace(/\D/g, ''))} placeholder="0" />
            <span className="affix">km</span>
          </div>
        </Field>
      </div>
      {acqOdo !== '' && odo !== '' && +odo > +acqOdo && (
        <Callout tone="info">
          {num(+odo - +acqOdo)} km driven before you started logging{acqDate ? ` (since ${fmtDate(acqDate)})` : ''} — included in your lifetime totals.
        </Callout>
      )}

      <div className="section-title">Service</div>
      <div className="grid g-2">
        <Field label="Service every">
          <div className="input-affix">
            <input className="input" inputMode="numeric" value={interval} onChange={(e) => setIntervalKm(e.target.value.replace(/[^\d]/g, ''))} />
            <span className="affix">km</span>
          </div>
        </Field>
        <Field label="Last service at" hint="Leave empty if it was just done">
          <div className="input-affix">
            <input className="input" inputMode="numeric" value={lastService} onChange={(e) => setLastService(e.target.value.replace(/[^\d]/g, ''))} placeholder={odo || '0'} />
            <span className="affix">km</span>
          </div>
        </Field>
      </div>

      <div className="section-title">Look</div>
      <div className="row wrap" style={{ gap: 16, alignItems: 'center' }}>
        <div className="photo-pick" onClick={() => fileRef.current?.click()}>
          {photo || stock ? <img src={photo ?? stock!.url} alt="" /> : <CarSilhouette body={body || spec?.body || 'hatchback'} color={color} width="100%" />}
          <span className="photo-pick-btn"><Camera size={14} /> {photo ? 'Change photo' : 'Use my own photo'}</span>
        </div>
        {photo && (
          <button className="btn ghost sm" onClick={() => setPhoto(undefined)}><X size={14} /> Remove photo</button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) setPhoto(await compressPhoto(f));
            e.target.value = '';
          }}
        />
        <div className="row wrap" style={{ gap: 8 }}>
          {CAR_COLORS.map((c) => (
            <button
              key={c}
              onClick={() => setColor(c)}
              aria-label={`Color ${c}`}
              style={{
                width: 28, height: 28, borderRadius: 9, background: c, border: 0,
                boxShadow: color === c ? `0 0 0 2px var(--surface-solid), 0 0 0 4px ${c}` : 'inset 0 0 0 1px var(--hair-2)',
              }}
            />
          ))}
        </div>
      </div>
    </Modal>
  );
}

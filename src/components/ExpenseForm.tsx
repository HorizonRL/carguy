import { useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import { Field, Modal, Segmented, Switch } from './ui';
import { CATEGORIES_FOR, CATEGORY_INFO, RECURRENCE_LABEL } from '../lib/expenses';
import { actions, toast, today, uid } from '../lib/store';
import { currencySymbol, money } from '../lib/format';
import { useSettings } from '../lib/hooks';
import type { Car, Expense, ExpenseCategory, Recurrence } from '../lib/types';

export function ExpenseForm({
  car,
  expense,
  preset,
  odometer,
  onClose,
}: {
  car: Car;
  expense?: Expense;
  preset?: ExpenseCategory;
  odometer: number;
  onClose: () => void;
}) {
  const s = useSettings();
  const cats = CATEGORIES_FOR[car.ownership ?? 'owned'];
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category ?? preset ?? cats[0]);
  const [title, setTitle] = useState(expense?.title ?? '');
  const [amount, setAmount] = useState(expense ? String(expense.amount) : '');
  const [date, setDate] = useState(expense?.date ?? (category === 'purchase' && car.acquiredDate ? car.acquiredDate : today()));
  const [recurrence, setRecurrence] = useState<Recurrence>(expense?.recurrence ?? CATEGORY_INFO[category].recurrence);
  const [endDate, setEndDate] = useState(expense?.endDate ?? '');
  const [vendor, setVendor] = useState(expense?.vendor ?? '');
  const [odo, setOdo] = useState(expense?.odometer != null ? String(expense.odometer) : '');
  const [note, setNote] = useState(expense?.note ?? '');
  const [zeroService, setZeroService] = useState(false);

  const pickCategory = (c: ExpenseCategory) => {
    setCategory(c);
    if (!expense) setRecurrence(CATEGORY_INFO[c].recurrence);
    if (c === 'garage' && !odo) setOdo(String(Math.round(odometer)));
  };

  const amt = parseFloat(amount.replace(',', '.'));
  const valid = amt > 0 && /^\d{4}-\d{2}-\d{2}$/.test(date);
  const service = car.maintenance[0];

  const save = () => {
    if (!valid) return;
    const e: Expense = {
      id: expense?.id ?? uid(),
      carId: car.id,
      category,
      title: title.trim() || CATEGORY_INFO[category].label,
      amount: Math.round(amt * 100) / 100,
      date,
      recurrence,
      endDate: recurrence !== 'once' && endDate ? endDate : undefined,
      odometer: odo ? +odo : undefined,
      vendor: vendor.trim() || undefined,
      note: note.trim() || undefined,
      createdAt: expense?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
      sync: 'pending',
    };
    actions.saveExpense(e);
    if (zeroService && service) actions.resetMaintenance(car.id, service.id, odo ? +odo : odometer, date);
    toast(`${CATEGORY_INFO[category].label}: ${money(e.amount, s, 2)}${recurrence !== 'once' ? ` · ${RECURRENCE_LABEL[recurrence].toLowerCase()}` : ''}`);
    onClose();
  };

  return (
    <Modal
      title={expense ? 'Edit expense' : 'New expense'}
      onClose={onClose}
      footer={
        <>
          {expense && (
            <button
              className="btn ghost danger"
              style={{ marginRight: 'auto' }}
              onClick={() => {
                if (confirm('Delete this expense?')) {
                  actions.deleteExpense(expense.id);
                  onClose();
                }
              }}
            >
              <Trash2 size={15} /> Delete
            </button>
          )}
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={!valid} onClick={save}><Check size={16} /> Save</button>
        </>
      }
    >
      <div className="row wrap" style={{ gap: 6 }}>
        {cats.map((c) => (
          <button key={c} className={`btn sm ${category === c ? 'primary' : ''}`} onClick={() => pickCategory(c)}>
            <span>{CATEGORY_INFO[c].emoji}</span> {CATEGORY_INFO[c].label}
          </button>
        ))}
      </div>
      {CATEGORY_INFO[category].hint && <div className="xs faint" style={{ marginTop: -6 }}>{CATEGORY_INFO[category].hint}</div>}

      <div className="grid g-2">
        <Field label="Amount">
          <div className="input-affix">
            <input className="input big" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" autoFocus />
            <span className="affix">{currencySymbol(s)}</span>
          </div>
        </Field>
        <Field label={recurrence === 'once' ? 'Date' : 'First payment'}>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>

      <Field label="Repeats">
        <Segmented<Recurrence>
          value={recurrence}
          onChange={setRecurrence}
          options={(['once', 'monthly', 'quarterly', 'yearly'] as Recurrence[]).map((r) => ({ value: r, label: RECURRENCE_LABEL[r] }))}
        />
      </Field>
      {recurrence !== 'once' && (
        <Field label="Ends (optional)" hint="Leave empty while it’s still running">
          <input className="input" type="date" value={endDate} min={date} onChange={(e) => setEndDate(e.target.value)} />
        </Field>
      )}

      <div className="grid g-2">
        <Field label="Description">
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={category === 'garage' ? 'e.g. 30,000 km service, brake pads' : CATEGORY_INFO[category].label} />
        </Field>
        <Field label={category === 'garage' ? 'Garage' : category === 'insurance' ? 'Insurer' : 'Vendor'}>
          <input className="input" value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="Optional" />
        </Field>
        {(category === 'garage' || category === 'tires' || category === 'test') && (
          <Field label="Odometer">
            <div className="input-affix">
              <input className="input" inputMode="numeric" value={odo} onChange={(e) => setOdo(e.target.value.replace(/\D/g, ''))} placeholder={String(Math.round(odometer))} />
              <span className="affix">km</span>
            </div>
          </Field>
        )}
        <Field label="Note">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />
        </Field>
      </div>
      {category === 'garage' && service && !expense && (
        <Switch on={zeroService} onChange={setZeroService} title={`This was the ${service.name.toLowerCase()}`} desc="Also zero the service counter at this odometer" />
      )}
    </Modal>
  );
}

'use client';

import { useState } from 'react';
import { CHILD_COLORS, Swatch } from './initial';
import { inputCls, labelCls } from './ui';

const seg = (on: boolean) => `rounded-lg py-2 text-sm ${on ? 'bg-surface font-extrabold shadow-sm' : 'text-muted'}`;

/**
 * A child's details, for adding one or editing one, on one short screen: name (with their colour beside it), born or due and one date, gender (which picks the
 * growth chart and which clothes count), an optional length, then three rows that open in place: size now (from the birth
 * date unless picked; editing adds "up to"), clothes that count, and colour. Editing leaves out the length (measurements
 * have their own list).
 */
export interface ChildInitial { name: string; birthDate: string; dueDate: string; gender: 'girl' | 'boy' | ''; wears: string; sizeId: string; sizeToId: string }

export function ChildFields({ sizes, defaultColor, today, initial }: { sizes: { id: string; name: string }[]; defaultColor: string; today: string; initial?: ChildInitial }) {
  const editing = Boolean(initial);
  const [name, setName] = useState(initial?.name ?? '');
  const [due, setDue] = useState(Boolean(initial && !initial.birthDate && initial.dueDate));
  const [gender, setGender] = useState<'girl' | 'boy' | ''>(initial?.gender ?? '');
  const [girls, setGirls] = useState((initial?.wears ?? 'any') !== 'boy');
  const [boys, setBoys] = useState((initial?.wears ?? 'any') !== 'girl');
  const [wearsTouched, setWearsTouched] = useState(editing);
  const [size, setSize] = useState(initial?.sizeId ?? '');
  const [sizeTo, setSizeTo] = useState(initial?.sizeToId ?? '');
  const [color, setColor] = useState(defaultColor);
  const [open, setOpen] = useState<'size' | 'wears' | 'color' | null>(null);
  const pickGender = (g: 'girl' | 'boy') => {
    setGender(g);
    if (!wearsTouched) { setGirls(g === 'girl'); setBoys(g === 'boy'); }
  };
  const wears = girls && boys ? 'any' : girls ? 'girl' : 'boy';
  const wearsText = wears === 'any' ? 'Anything' : wears === 'girl' ? 'Girl’s and neutral' : 'Boy’s and neutral';
  const colorName = CHILD_COLORS.find(([v]) => v === color)?.[1] ?? '';
  const row = (key: 'size' | 'wears' | 'color', label: string, value: React.ReactNode, body: React.ReactNode) => (
    <div className="border-t border-line first:border-t-0">
      <button type="button" aria-expanded={open === key} onClick={() => setOpen(open === key ? null : key)} className="flex min-h-12 w-full items-center justify-between gap-3 text-left text-sm">
        <span className="text-muted">{label}</span>
        <span className="flex items-center gap-2">{value}<span aria-hidden="true" className={`text-muted ${open === key ? 'rotate-90' : ''}`}>›</span></span>
      </button>
      {/* Closed rows stay in the form (hidden), so their values still submit. */}
      <div className={open === key ? 'pb-3' : 'hidden'}>{body}</div>
    </div>
  );
  const pill = (on: boolean) => `flex h-9 items-center rounded-full border px-3.5 text-sm ${on ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface'}`;
  return (
    <>
      <div className="flex items-end gap-3">
        <label className={`${labelCls} flex-1`}>Name
          <input className={inputCls} name="name" maxLength={80} required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button type="button" onClick={() => setOpen('color')} aria-label={`Color: ${colorName}. Change`} className="mb-0.5 shrink-0"><Swatch tone={color} /></button>
      </div>

      <div className="grid grid-cols-[1fr_1.3fr] items-end gap-3">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-line/60 p-1" role="radiogroup" aria-label="Born or due">
          <button type="button" role="radio" aria-checked={!due} className={seg(!due)} onClick={() => setDue(false)}>Born</button>
          <button type="button" role="radio" aria-checked={due} className={seg(due)} onClick={() => setDue(true)}>Due</button>
        </div>
        <label className={labelCls}>{due ? 'Due date' : 'Birth date'}
          <input key={due ? 'due' : 'birth'} className={inputCls} type="date" name={due ? 'dueDate' : 'birthDate'} max={due ? undefined : today} min={due && !editing ? today : undefined}
            defaultValue={due ? initial?.dueDate : initial?.birthDate} />
        </label>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Gender</span>
        {/* Required: it picks the growth chart. */}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-line/60 p-1">
          {(['girl', 'boy'] as const).map((g) => (
            <label key={g} className={`${seg(gender === g)} cursor-pointer text-center has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent`}>
              <input type="radio" name="growthReference" value={`${g}s`} required checked={gender === g} onChange={() => pickGender(g)} className="sr-only" />
              {g === 'girl' ? 'Girl' : 'Boy'}
            </label>
          ))}
        </div>
        <span className="text-xs text-muted">Picks their growth chart for the size forecast.</span>
      </div>

      {!editing && <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Latest length <span className="font-normal text-muted">· optional</span></legend>
        <div className="grid grid-cols-2 gap-3">
          <input className={inputCls} type="number" name="length" min={10} max={60} step={0.25} inputMode="decimal" placeholder="Inches" aria-label="Inches" />
          <input className={inputCls} type="date" name="measuredOn" defaultValue={today} max={today} aria-label="Measured on" />
        </div>
      </fieldset>}

      <div className="rounded-xl border border-line bg-surface px-3">
        {row('size', 'Size now', size ? `${sizes.find((s) => s.id === size)?.name ?? ''}${sizeTo && sizeTo !== size ? ` to ${sizes.find((s) => s.id === sizeTo)?.name ?? ''}` : ''}` : due ? 'Not born yet' : 'From birth date',
          <div className="flex flex-col gap-2">
            <select className={inputCls} name="currentSizeId" value={size} onChange={(e) => setSize(e.target.value)} aria-label="Size now">
              <option value="">Work it out from the birth date</option>
              {sizes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            {editing && size && (
              <label className={labelCls}>Between sizes? Up to
                <select className={inputCls} name="currentSizeToId" value={sizeTo} onChange={(e) => setSizeTo(e.target.value)}>
                  <option value="">Just this size</option>
                  {sizes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
            )}
          </div>)}
        {row('wears', 'Clothes that count', wearsText,
          <>
            <input type="hidden" name="wears" value={wears} />
            <div className="flex flex-wrap gap-2">
              <span className={`${pill(true)} opacity-80`}>Neutral</span>
              <button type="button" aria-pressed={boys} className={pill(boys)} onClick={() => { if (boys && !girls) return; setWearsTouched(true); setBoys(!boys); }}>Boys</button>
              <button type="button" aria-pressed={girls} className={pill(girls)} onClick={() => { if (girls && !boys) return; setWearsTouched(true); setGirls(!girls); }}>Girls</button>
            </div>
            <span className="mt-1.5 block text-xs text-muted">Which clothes in the shared closet count for them. Neutral always does.</span>
          </>)}
        {row('color', 'Color', <><Swatch tone={color} />{colorName}</>,
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Color">
            <input type="hidden" name="color" value={color} />
            {CHILD_COLORS.map(([v, l]) => (
              <button key={v} type="button" role="radio" aria-checked={color === v} title={l} aria-label={l} onClick={() => setColor(v)}
                className={`flex size-9 items-center justify-center rounded-full border-2 ${color === v ? 'border-accent' : 'border-transparent'}`}><Swatch tone={v} /></button>
            ))}
          </div>)}
      </div>
    </>
  );
}

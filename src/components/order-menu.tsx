'use client';

import { release, showToast } from '@/lib/toast';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ItemIcon } from '@/components/item-icon';
import { Sheet } from '@/components/sheet';
import { btnCls, btnGhostCls, inputCls } from '@/components/ui';
import { cancelOrderRest, editOrder } from '@/app/(app)/shopping/actions';

export interface OrderEditLine { item: string; categoryId: string; typeName: string; sizeLabel: string; icon: string; ordered: number; received: number }

/**
 * The ⋯ on an order card: Edit order (name, how many of each item, add an item), Cancel what's left, and Delete the order
 * while nothing of it has arrived. Returned and deleting a received order are on its History page.
 */
export function OrderMenu({ orderId, name, lines, types, sizes, back }: {
  orderId: string;
  name: string;
  lines: OrderEditLine[];
  types: { id: string; name: string; icon: string; group?: string }[];
  sizes: { sizeId: string; label: string }[];
  back: string;
}) {
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(name);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [added, setAdded] = useState<{ categoryId: string; sizeId: string; qty: number }[]>([]);
  const [cat, setCat] = useState('');
  const [size, setSize] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const nothingArrived = lines.every((l) => l.received === 0);
  const q = (l: OrderEditLine) => qty[l.item] ?? l.ordered;

  const open = () => {
    setMenu(false);
    setTitle(name);
    setQty({});
    setAdded([]);
    setError(undefined);
    setEditing(true);
  };
  async function save(all?: 'delete') {
    setSaving(true);
    setError(undefined);
    try {
      const payload = all === 'delete'
        ? lines.map((l) => ({ item: l.item, qty: 0 }))
        : [...lines.filter((l) => q(l) !== l.ordered).map((l) => ({ item: l.item, qty: q(l) })), ...added];
      const res = await editOrder(orderId, all === 'delete' ? name : title, payload);
      if (res.error) setError(res.error);
      else {
        setEditing(false);
        setMenu(false);
        router.refresh();
      }
    } catch {
      setError('Could not reach the server. Try again when you have signal.');
    }
    setSaving(false);
  }
  const typeOf = (id: string) => types.find((t) => t.id === id);
  const sizeOf = (id: string) => sizes.find((z) => z.sizeId === id)?.label ?? '';
  const step = 'flex size-9 items-center justify-center rounded-full border border-line bg-surface text-lg font-bold text-accent disabled:opacity-40';
  const item = 'block w-full rounded-lg px-3 py-2.5 text-left hover:bg-accent-soft';

  return (
    <div className="relative">
      <button type="button" aria-label={`More for ${name}`} aria-expanded={menu} onClick={() => setMenu((m) => !m)}
        className="flex size-9 items-center justify-center rounded-full border border-line bg-surface text-lg leading-none">⋯</button>
      {menu && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} aria-hidden="true" />
          <div className="absolute right-0 z-20 mt-2 w-60 rounded-xl border border-line bg-surface p-1.5 text-sm shadow-lg">
            <button type="button" className={item} onClick={open}>Edit order…</button>
            {!nothingArrived && (
              <form action={cancelOrderRest}>
                <input type="hidden" name="back" value={back} />
                <input type="hidden" name="id" value={orderId} />
                <button type="submit" className={item}>Cancel what&apos;s left<span className="block text-xs text-muted">What already arrived stays.</span></button>
              </form>
            )}
            {nothingArrived && (
              <button type="button" className={`${item} text-bad`} disabled={saving}
                onClick={() => {
                  setMenu(false);
                  // Hidden at once with Undo; deleted when the message goes.
                  showToast({ text: `Order ${name} deleted`, hide: [orderId], undo: () => {}, done: async () => {
                    let error: string | undefined;
                    try { error = (await editOrder(orderId, name, lines.map((l) => ({ item: l.item, qty: 0 })))).error; } catch { error = 'Could not reach the server, so the order was not deleted.'; }
                    if (error) { release(orderId); showToast({ text: error }); }
                    router.refresh();
                  } });
                }}>Delete the order</button>
            )}
            {error && !editing && <p role="alert" className="px-3 py-1 text-xs text-bad">{error}</p>}
          </div>
        </>
      )}
      {editing && (
        <Sheet onClose={() => setEditing(false)} label={`Edit ${name}`}>
          <h2 className="font-display text-lg font-bold">Edit order</h2>
          <label className="flex flex-col gap-1 text-sm font-semibold">Name
            <input className={inputCls} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <ul className="max-h-[45vh] overflow-y-auto">
            {lines.map((l) => (
              <li key={l.item} className="flex min-h-14 items-center gap-3 border-t border-line py-2 first:border-t-0">
                <ItemIcon itemKey={l.icon} size={24} className="shrink-0 text-accent" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className="truncate text-sm">{l.typeName} {l.sizeLabel}</b>
                  <span className="text-xs text-muted">{l.received ? `${l.received} already arrived` : q(l) === 0 ? 'Comes off the order' : 'Nothing arrived yet'}</span>
                </span>
                <span className="flex items-center gap-1.5" role="group" aria-label={`How many ${l.typeName} ${l.sizeLabel} ordered`}>
                  <button type="button" className={step} aria-label="One fewer ordered" disabled={q(l) <= l.received} onClick={() => setQty((m) => ({ ...m, [l.item]: q(l) - 1 }))}>−</button>
                  <output className="w-6 text-center font-bold tabular-nums">{q(l)}</output>
                  <button type="button" className={step} aria-label="One more ordered" disabled={q(l) >= 999} onClick={() => setQty((m) => ({ ...m, [l.item]: q(l) + 1 }))}>+</button>
                </span>
              </li>
            ))}
            {added.map((a, i) => (
              <li key={`n${i}`} className="flex min-h-14 items-center gap-3 border-t border-line py-2">
                <ItemIcon itemKey={typeOf(a.categoryId)?.icon ?? 'g_other'} size={24} className="shrink-0 text-accent" />
                <span className="flex min-w-0 flex-1 flex-col"><b className="truncate text-sm">{typeOf(a.categoryId)?.name} {sizeOf(a.sizeId)}</b><span className="text-xs text-good">Added</span></span>
                <span className="flex items-center gap-1.5">
                  <button type="button" className={step} aria-label="One fewer" onClick={() => setAdded((xs) => xs.flatMap((x, j) => (j !== i ? [x] : x.qty > 1 ? [{ ...x, qty: x.qty - 1 }] : [])))}>−</button>
                  <output className="w-6 text-center font-bold tabular-nums">{a.qty}</output>
                  <button type="button" className={step} aria-label="One more" disabled={a.qty >= 999} onClick={() => setAdded((xs) => xs.map((x, j) => (j === i ? { ...x, qty: x.qty + 1 } : x)))}>+</button>
                </span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-end gap-2 border-t border-line pt-3">
            <select className={`${inputCls} min-w-0 flex-1`} value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Item type to add">
              <option value="">Add an item…</option>
              {/* Under their group headings, in the closet's order (types arrive sorted by group, then type). */}
              {[...types.reduce((m, t) => m.set(t.group ?? 'Other', [...(m.get(t.group ?? 'Other') ?? []), t]), new Map<string, typeof types>()).entries()].map(([g, list]) => (
                <optgroup key={g} label={g}>{list.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>
              ))}
            </select>
            <select className={`${inputCls} w-28`} value={size} onChange={(e) => setSize(e.target.value)} aria-label="Size to add">
              <option value="">Size…</option>
              {sizes.map((z) => <option key={z.sizeId} value={z.sizeId}>{z.label}</option>)}
            </select>
            <button type="button" className={btnGhostCls} disabled={!cat || !size}
              onClick={() => { setAdded((xs) => [...xs, { categoryId: cat, sizeId: size, qty: 1 }]); setCat(''); setSize(''); }}>Add</button>
          </div>
          {error && <p role="alert" className="text-sm text-bad">{error}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className={btnGhostCls} onClick={() => setEditing(false)}>Cancel</button>
            <button type="button" className={btnCls} disabled={saving || !title.trim()} onClick={() => save()}>{saving ? 'Saving…' : 'Save changes'}</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

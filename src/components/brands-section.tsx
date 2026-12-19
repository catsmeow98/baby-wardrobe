import { FormMessage } from '@/components/form-message';
import { btnCls, btnGhostCls, inputCls } from '@/components/ui';
import type { Ctx } from '@/lib/context';
import { loadBrands } from '@/lib/forecast-data';
import { addBrand, mergeBrand, updateBrand } from '@/app/(app)/brands/actions';
import { UndoDelete } from '@/components/undo-delete';

/**
 * Brands under Settings: how many items each has, with rename, merge and delete. Most-used first; brands with no items are
 * folded away at the end. (Fit ratings are hidden for now; the data and the forecast math are kept.)
 */
export async function BrandsSection({ ctx, error, ok }: { ctx: Ctx; error?: string; ok?: string }) {
  const [brands, { data: used }] = await Promise.all([
    loadBrands(ctx),
    ctx.supabase.from('inventory_items').select('brand_id').eq('owner_id', ctx.user.id).not('brand_id', 'is', null),
  ]);
  const itemCount = new Map<string, number>();
  for (const r of (used ?? []) as { brand_id: string }[]) itemCount.set(r.brand_id, (itemCount.get(r.brand_id) ?? 0) + 1);
  const count = (id: string) => itemCount.get(id) ?? 0;
  const inUse = brands.filter((b) => count(b.id) > 0 || b.editable).sort((a, b) => count(b.id) - count(a.id) || a.name.localeCompare(b.name));
  const others = brands.filter((b) => count(b.id) === 0 && !b.editable);
  return (
    <section id="brands" className="flex scroll-mt-4 flex-col gap-3">
      <div>
        <h2 className="font-display text-xl font-bold">Brands</h2>
        <p className="text-sm text-muted">The brands on your items. Rename, merge or delete your own.</p>
      </div>
      <FormMessage error={error} message={ok} />
      <ul className="rounded-xl border border-line bg-surface px-4">
        {inUse.length === 0 && <li className="py-6 text-center text-muted">No brands yet. They&apos;re added when you give an item a brand.</li>}
        {inUse.map((b) => {
          const n = count(b.id);
          return (
            <li key={b.id} data-del-id={b.id} className="flex flex-col gap-1.5 border-t border-line py-3 first:border-t-0">
              <div className="flex items-center justify-between gap-2">
                <b className="truncate">{b.name}</b>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                <span>{n} item{n === 1 ? '' : 's'}</span>
              </div>
              {b.editable && (
                <details className="text-sm">
                  <summary className="cursor-pointer py-1 text-muted">Edit</summary>
                  <div className="flex flex-col gap-3 pt-2">
                    <form action={updateBrand} className="flex items-center gap-2">
                      <input type="hidden" name="id" value={b.id} />
                      <input className={`${inputCls} min-w-0 flex-1`} name="name" defaultValue={b.name} maxLength={80} required aria-label="Brand name" />
                      <button className={btnGhostCls} type="submit">Rename</button>
                    </form>
                    {inUse.length > 1 && (
                      <form action={mergeBrand} className="flex items-center gap-2">
                        <input type="hidden" name="id" value={b.id} />
                        <select className={`${inputCls} min-w-0 flex-1`} name="into" defaultValue="" required aria-label={`Merge ${b.name} into`}>
                          <option value="" disabled>Merge into…</option>
                          {inUse.filter((x) => x.id !== b.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                        </select>
                        <button className={btnGhostCls} type="submit">Merge</button>
                      </form>
                    )}
                    <div className="flex flex-wrap gap-4">
                      <UndoDelete kind="brand" id={b.id} text={n > 0 ? `${b.name} deleted. ${n} item${n === 1 ? '' : 's'} now have no brand.` : `${b.name} deleted`} className="tap text-bad underline">Delete{n > 0 ? ` (${n} item${n === 1 ? '' : 's'} lose the brand)` : ''}</UndoDelete>
                    </div>
                  </div>
                </details>
              )}
            </li>
          );
        })}
      </ul>
      {others.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">{others.length} more brand{others.length === 1 ? '' : 's'} you haven&apos;t used</summary>
          <p className="pt-2 text-muted">{others.map((b) => b.name).join(', ')}</p>
        </details>
      )}
      <form action={addBrand} className="flex items-center gap-2">
        <input className={`${inputCls} min-w-0 flex-1`} name="name" maxLength={80} required placeholder="New brand" aria-label="New brand" />
        <button className={btnCls} type="submit">Add</button>
      </form>
    </section>
  );
}

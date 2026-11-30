import Link from 'next/link';
import type { Metadata } from 'next';
import { getContext } from '@/lib/context';
import { FormMessage } from '@/components/form-message';
import { btnCls, btnGhostCls, inputCls, labelCls } from '@/components/ui';
import { KEPT_STATUSES } from '@/lib/domain';
import { addCategory, addGroup, deleteCategory, deleteGroup, hideGroup, hideItemType, restoreDefaults, saveGroup, saveItemType } from './actions';
import { TypeIcon } from '@/components/item-icon';

export const metadata: Metadata = { title: 'Item types' };

/** Marks a built-in. The person can still rename, move or delete it. */
const Star = () => <span title="Built-in default. You can edit or delete it." aria-label="Built-in default" className="text-warn">★</span>;

export default async function CategoriesPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const ctx = await getContext();
  const child = ctx.active;

  // Pieces of each item type in the active child's closet (kept pieces: active, stored, or spares at daycare), and how many
  // records of any kind use each custom item type. A custom item type that is in use cannot be deleted.
  const [{ data: closet }, { data: items }, { data: goals }, { data: shop }] = await Promise.all([
    child
      ? ctx.supabase.from('inventory_items').select('category_id, quantity').in('child_id', ctx.children.map((c) => c.id)).in('status', [...KEPT_STATUSES])
      : Promise.resolve({ data: [] as { category_id: string; quantity: number }[] }),
    ctx.supabase.from('inventory_items').select('category_id'),
    ctx.supabase.from('wardrobe_goals').select('category_id'),
    ctx.supabase.from('shopping_items').select('category_id'),
  ]);
  const pieces = new Map<string, number>();
  for (const r of (closet ?? []) as { category_id: string; quantity: number }[]) pieces.set(r.category_id, (pieces.get(r.category_id) ?? 0) + r.quantity);
  const uses = new Map<string, number>();
  for (const r of [...(items ?? []), ...(goals ?? []), ...(shop ?? [])] as { category_id: string }[]) uses.set(r.category_id, (uses.get(r.category_id) ?? 0) + 1);

  const typesIn = (groupId: string) => ctx.categories.filter((c) => c.group_id === groupId);
  const piecesIn = (groupId: string) => typesIn(groupId).reduce((n, c) => n + (pieces.get(c.id) ?? 0), 0);
  const hiddenTypes = ctx.allCategories.filter((c) => c.hidden && c.is_default);
  const hiddenGroups = ctx.allGroups.filter((g) => g.hidden && g.is_default);
  const edited = ctx.allCategories.some((c) => c.is_default && (c.name !== c.base_name || c.hidden)) || ctx.allGroups.some((g) => g.is_default && (g.name !== g.base_name || g.hidden));

  const groupSelect = (name: string, value?: string) => (
    <select className={inputCls} name={name} defaultValue={value ?? ctx.groups[0]?.id} required>
      {ctx.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
    </select>
  );

  // One list grouped by item category. Each type is a row: icon, name, pieces, and a ⋯ for rename, move and delete.
  // New types are added at the end of their category; a new category at the bottom. Deleted built-ins are folded away.
  const menu = 'absolute right-0 z-20 mt-1 flex w-72 flex-col gap-3 rounded-xl border border-line bg-surface p-3 text-sm shadow-lg';
  const dots = 'flex size-9 cursor-pointer list-none items-center justify-center rounded-full text-lg text-muted hover:bg-line/60 [&::-webkit-details-marker]:hidden';
  return (
    <>
      <Link href="/settings" className="text-sm text-accent underline">← Settings</Link>
      <div>
        <h1 className="font-display text-2xl font-bold">Item types</h1>
        <p className="text-sm text-muted">Grouped by item category. Built-ins (<Star />) can be renamed, moved or deleted; changes are yours alone.</p>
      </div>
      <FormMessage error={sp.error} message={sp.ok} />

      {ctx.groups.map((g) => {
        const types = typesIn(g.id);
        return (
          <section key={g.id} className="rounded-xl border border-line bg-surface px-4 pb-2 pt-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold">{g.is_default && <Star />} {g.name} <span className="text-sm font-normal text-muted">· {piecesIn(g.id)} piece{piecesIn(g.id) === 1 ? '' : 's'}</span></h2>
              <details className="relative">
                <summary className={dots} aria-label={`More for ${g.name}`}>⋯</summary>
                <div className={menu}>
                  <form action={saveGroup} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={g.id} />
                    <input className={`${inputCls} min-w-0 flex-1`} name="name" defaultValue={g.name} maxLength={60} required aria-label="Item category name" />
                    <button className={btnGhostCls} type="submit">Rename</button>
                  </form>
                  {g.is_default ? (
                    <form action={hideGroup}><input type="hidden" name="id" value={g.id} /><button className="text-bad underline" type="submit">Delete (hides its item types too)</button></form>
                  ) : types.length === 0 ? (
                    <form action={deleteGroup}><input type="hidden" name="id" value={g.id} /><button className="text-bad underline" type="submit">Delete</button></form>
                  ) : <span className="text-xs text-muted">Move or delete its item types to delete it.</span>}
                </div>
              </details>
            </div>
            <ul>
              {types.map((c) => {
                const n = pieces.get(c.id) ?? 0;
                const used = uses.get(c.id) ?? 0;
                return (
                  <li key={c.id} className="flex items-center gap-3 border-t border-line py-2 first:border-t-0">
                    <TypeIcon type={c} size={24} className="shrink-0 text-accent" />
                    <span className="min-w-0 flex-1 truncate text-sm">{c.is_default && <Star />} {c.name}</span>
                    <span className="shrink-0 text-xs tabular-nums text-muted">{n}</span>
                    <details className="relative shrink-0">
                      <summary className={dots} aria-label={`More for ${c.name}`}>⋯</summary>
                      <div className={menu}>
                        <form action={saveItemType} className="flex flex-col gap-2">
                          <input type="hidden" name="id" value={c.id} />
                          <label className={labelCls}>Name<input className={inputCls} name="name" defaultValue={c.name} maxLength={60} required /></label>
                          <label className={labelCls}>Item category{groupSelect('groupId', c.group_id)}</label>
                          <div><button className={btnGhostCls} type="submit">Save</button></div>
                        </form>
                        {c.is_default ? (
                          <form action={hideItemType}><input type="hidden" name="id" value={c.id} /><button className="text-bad underline" type="submit">Delete</button></form>
                        ) : used === 0 ? (
                          <form action={deleteCategory}><input type="hidden" name="id" value={c.id} /><button className="text-bad underline" type="submit">Delete</button></form>
                        ) : <span className="text-xs text-muted">Used by {used} record{used === 1 ? '' : 's'}, so it can&apos;t be deleted.</span>}
                      </div>
                    </details>
                  </li>
                );
              })}
              <li className="border-t border-line py-2 first:border-t-0">
                <details>
                  <summary className="cursor-pointer list-none text-sm font-semibold text-accent [&::-webkit-details-marker]:hidden">+ Add item type</summary>
                  <form action={addCategory} className="flex items-center gap-2 pt-2">
                    <input type="hidden" name="groupId" value={g.id} />
                    <input className={`${inputCls} min-w-0 flex-1`} name="name" maxLength={60} placeholder="For example, Costume" required aria-label={`New item type in ${g.name}`} />
                    <button className={btnCls} type="submit">Add</button>
                  </form>
                </details>
              </li>
            </ul>
          </section>
        );
      })}

      <form action={addGroup} className="flex items-center gap-2">
        <input className={`${inputCls} min-w-0 flex-1`} name="name" maxLength={60} placeholder="New item category, like Special occasions" required aria-label="New item category" />
        <button className={btnGhostCls} type="submit">+ Add category</button>
      </form>

      {(hiddenTypes.length > 0 || hiddenGroups.length > 0 || edited) && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">Deleted built-ins{hiddenGroups.length + hiddenTypes.length ? ` (${hiddenGroups.length + hiddenTypes.length})` : ''} and restoring</summary>
          <ul className="pt-2">
            {hiddenGroups.map((g) => (
              <li key={g.id} className="flex items-center justify-between gap-3 border-t border-line py-2 first:border-t-0">
                <span><Star /> {g.name} <span className="text-muted">(item category)</span></span>
                <form action={hideGroup}><input type="hidden" name="id" value={g.id} /><input type="hidden" name="restore" value="1" /><button className="text-accent underline" type="submit">Restore</button></form>
              </li>
            ))}
            {hiddenTypes.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 border-t border-line py-2 first:border-t-0">
                <span><Star /> {c.name}</span>
                <form action={hideItemType}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="restore" value="1" /><button className="text-accent underline" type="submit">Restore</button></form>
              </li>
            ))}
          </ul>
          <form action={restoreDefaults} className="flex flex-col gap-1 pt-2">
            <div><button className={btnGhostCls} type="submit">Restore all built-ins to the originals</button></div>
            <p className="text-xs text-muted">Undoes every rename, move and delete of a built-in. Your own item types and categories stay.</p>
          </form>
        </details>
      )}
    </>
  );
}

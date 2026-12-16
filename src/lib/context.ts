import { planFrom, type PlanRow } from '@/lib/plan';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { CategoryRow, ChildRow, GroupRow, ItemRow, ShoppingRow, SizeRow, GoalRow } from '@/lib/db';
import type { ClosetItem, Goal, InventoryItem, MonthClass, ShoppingItem } from '@/lib/domain';

export const CHILD_COOKIE = 'bw_child';

/** Loads who is signed in, their children, the active child, and the shared size and category lists. */
export async function getContext() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const [{ data: childRows }, { data: sizeData }, { data: catData }, { data: groupData }, { data: catPrefData }, { data: groupPrefData }, { data: settingsRow }, { data: planRow }] = await Promise.all([
    supabase.from('children').select('*').order('created_at'),
    supabase.from('sizes').select('id, label, alias, sort_order').order('sort_order'),
    supabase.from('categories').select('id, name, sort_order, owner_id, group_id'),
    supabase.from('category_groups').select('id, name, sort_order, owner_id'),
    supabase.from('user_category_prefs').select('category_id, name, group_id, hidden'),
    supabase.from('user_group_prefs').select('group_id, name, hidden'),
    supabase.from('user_settings').select('remove_background, place_name, month_classes, setup_dismissed_at').maybeSingle(),
    // The plan (starting the 14-day trial on a first visit). Before migration 29 this errors, and the plan counts as Premium.
    supabase.rpc('my_plan'),
  ]);
  const plan = planFrom((planRow as PlanRow | null) ?? null);
  const allChildren = (childRows ?? []) as ChildRow[];
  // Free plan with several children (after Premium or the trial ended): only the kept child shows anywhere in the app.
  // The others are hidden, not deleted, and come back with Premium; Settings lists them all (allChildren).
  const keptId = plan.premium || allChildren.length < 2 ? null
    : plan.keptChildId && allChildren.some((c) => c.id === plan.keptChildId) ? plan.keptChildId : allChildren[0].id;
  const children = keptId ? allChildren.filter((c) => c.id === keptId) : allChildren;
  const sizes = (sizeData ?? []) as SizeRow[];
  // The person's own renames, moves and hides are applied on top of the shared built-ins here, once, for every page.
  const gPref = new Map(((groupPrefData ?? []) as { group_id: string; name: string | null; hidden: boolean }[]).map((p) => [p.group_id, p]));
  const cPref = new Map(((catPrefData ?? []) as { category_id: string; name: string | null; group_id: string | null; hidden: boolean }[]).map((p) => [p.category_id, p]));
  const allGroups: GroupRow[] = ((groupData ?? []) as { id: string; name: string; sort_order: number; owner_id: string | null }[])
    .map((g) => ({ ...g, base_name: g.name, name: gPref.get(g.id)?.name ?? g.name, hidden: gPref.get(g.id)?.hidden ?? false, is_default: g.owner_id === null }))
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  const groupById = new Map(allGroups.map((g) => [g.id, g]));
  const allCategories: CategoryRow[] = ((catData ?? []) as { id: string; name: string; sort_order: number; owner_id: string | null; group_id: string }[])
    .map((r) => {
      const p = cPref.get(r.id);
      const gid = p?.group_id && groupById.has(p.group_id) ? p.group_id : r.group_id;
      const g = groupById.get(gid);
      return {
        id: r.id, name: p?.name ?? r.name, base_name: r.name, sort_order: r.sort_order, owner_id: r.owner_id, group_id: gid,
        grp: g?.name ?? 'Other', group_order: g?.sort_order ?? 900, is_default: r.owner_id === null, hidden: p?.hidden ?? false,
      };
    })
    .sort((a, b) => a.group_order - b.group_order || a.grp.localeCompare(b.grp) || a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  // Pickers and lists show only what is not hidden. Records that already use a hidden item type still show its name.
  const categories = allCategories.filter((c) => !c.hidden && !groupById.get(c.group_id)?.hidden);
  const groups = allGroups.filter((g) => !g.hidden);
  const picked = (await cookies()).get(CHILD_COOKIE)?.value;
  // The app always shows everyone; pages filter by child with their own pills. With more than one child, `everyone` is on.
  // `active` is the child a one-child flow is for (the goal survey, a new outfit): the last one picked, else the first.
  const everyone = children.length > 1;
  const active = children.find((c) => c.id === picked) ?? children[0] ?? null;

  const orderOf = new Map(sizes.map((s) => [s.id, s.sort_order]));
  const sizeById = new Map(sizes.map((s) => [s.id, s]));
  const sizeByOrder = new Map(sizes.map((s) => [s.sort_order, s]));
  const catById = new Map(allCategories.map((c) => [c.id, c]));
  const currentSize = active?.current_size_id ? (orderOf.get(active.current_size_id) ?? null) : active?.due_date && !active.birth_date ? 0 : null;
  // Top of the current size range (the same as currentSize when the child is in one size). Never below the bottom.
  const toOrder = active?.current_size_to_id ? orderOf.get(active.current_size_to_id) : undefined;
  const currentSizeTo = currentSize === null ? null : Math.max(currentSize, toOrder ?? currentSize);
  // Every child's current size range, for a household view (shared closet, one shopping list).
  const sizesOf = new Map(children.map((c) => {
    // A baby on the way with no size set starts in Newborn.
    const from = c.current_size_id ? (orderOf.get(c.current_size_id) ?? null) : c.due_date && !c.birth_date ? 0 : null;
    const to = from === null ? null : Math.max(from, (c.current_size_to_id ? orderOf.get(c.current_size_to_id) : undefined) ?? from);
    return [c.id, { from, to }] as const;
  }));
  const wearers = children.map((c) => ({ id: c.id, wears: (c.wears ?? 'any') as 'any' | 'girl' | 'boy' }));
  // Each child's color for their initials: the one picked, else by the order they were added (see Initial).
  const COLORS = ['sage', 'peach', 'sky', 'lilac', 'butter', 'rose', 'mint', 'coral', 'teal', 'plum', 'sand', 'slate'];
  const toneOf = new Map(allChildren.map((c, n) => [c.id, c.color && COLORS.includes(c.color) ? c.color : COLORS[n % COLORS.length]]));
  const kids = children.map((c) => ({ id: c.id, name: c.name, from: sizesOf.get(c.id)?.from ?? null, to: sizesOf.get(c.id)?.to ?? null, wears: (c.wears ?? 'any') as 'any' | 'girl' | 'boy' }));

  // Account settings. Without a row (or before migration 11 is run) the defaults apply: remove backgrounds, no location.
  const s = settingsRow as { remove_background: boolean; place_name: string | null; month_classes: string[] | null; setup_dismissed_at: string | null } | null;
  const settings: Settings = {
    removeBackground: s?.remove_background ?? true,
    placeName: s?.place_name ?? null,
    monthClasses: s?.month_classes && s.month_classes.length === 12 ? (s.month_classes as MonthClass[]) : null,
    setupDismissedAt: s?.setup_dismissed_at ?? null,
  };

  return { supabase, user, plan, settings, children, allChildren, active, sizes, categories, allCategories, groups, allGroups, orderOf, sizeById, sizeByOrder, catById, currentSize, currentSizeTo, sizesOf, wearers, kids, everyone, toneOf };
}
export interface Settings {
  /** Remove the background from photos as they are added. */
  removeBackground: boolean;
  /** Where the person is, for local weather. Null when not set. */
  placeName: string | null;
  /** How each calendar month feels there, January first. Null when no location is set. */
  monthClasses: MonthClass[] | null;
  /** When the person dismissed the setup guide. Null when they have not. */
  setupDismissedAt: string | null;
}
export type Ctx = Awaited<ReturnType<typeof getContext>>;

/** Converts database rows into the shapes the tested domain code uses. */
export function toInventory(rows: ItemRow[], ctx: Pick<Ctx, 'orderOf'>, tagGroupOf?: Map<string, number>): ClosetItem[] {
  return rows.map((r) => ({
    id: r.id,
    childId: r.child_id ?? '',
    categoryId: r.category_id,
    quantity: r.quantity,
    status: r.status as InventoryItem['status'],
    condition: r.condition as InventoryItem['condition'],
    fitFrom: r.fit_from_size_id ? (ctx.orderOf.get(r.fit_from_size_id) ?? null) : null,
    fitTo: r.fit_to_size_id ? (ctx.orderOf.get(r.fit_to_size_id) ?? null) : null,
    // Fit always comes from the item's sizes and the child's size; a fit set by hand (an older setting) is ignored.
    fitOverride: null,
    gender: r.gender ?? null,
    name: r.name,
    brand: null,
    notes: r.notes,
    season: r.season,
    tagGroup: r.label_id ? (tagGroupOf?.get(r.label_id) ?? null) : null,
  }));
}

export function toGoals(rows: GoalRow[], ctx: Pick<Ctx, 'orderOf'>): Goal[] {
  return rows.map((g) => ({ childId: g.child_id, categoryId: g.category_id, size: ctx.orderOf.get(g.size_id) ?? 0, target: g.target_quantity }));
}

export function toShopping(rows: ShoppingRow[], ctx: Pick<Ctx, 'orderOf'>): ShoppingItem[] {
  return rows.map((s) => ({
    id: s.id, childId: s.child_id ?? '', categoryId: s.category_id, size: ctx.orderOf.get(s.size_id) ?? 0,
    needed: s.quantity_needed, ordered: s.quantity_ordered, received: s.quantity_received,
    status: s.status as ShoppingItem['status'],
  }));
}

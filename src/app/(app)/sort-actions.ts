'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getContext } from '@/lib/context';
import { limitMessage } from '@/lib/plan';
import { cleanTag, loadTags, saveTags, MAX_TAG_LENGTH } from '@/lib/tags';
import type { SortPrompt, SortUndo } from '@/lib/sort-types';
import { loadHousehold } from '@/lib/household-data';
import { loadSortPrompts, mergeUnpack } from '@/lib/sort-prompts';
import { pickItems, type PickItem } from '@/lib/outfit-data';
import { sizeName } from '@/lib/db';

const DAY = 86400000;
const REMIND_DAYS = 7;
const KEEP_DAYS = 61;
const refresh = () => ['/dashboard', '/closet', '/goals', '/shopping', '/settings', '/outfits'].forEach((p) => revalidatePath(p));
const ids = z.array(z.string().uuid()).min(1).max(500);
const kind = z.enum(['sort', 'unpack']);

/** Remind me later: these pieces leave the prompt for 7 days (saved to the account). */
export async function snoozePieces(itemIds: unknown, k: unknown): Promise<string | undefined> {
  const i = ids.safeParse(itemIds);
  const kk = kind.safeParse(k);
  if (!i.success || !kk.success) return 'Those pieces could not be found.';
  const ctx = await getContext();
  const until = new Date(Date.now() + REMIND_DAYS * DAY).toISOString();
  const { error } = await ctx.supabase.from('item_snoozes').upsert(i.data.map((item_id) => ({ item_id, kind: kk.data, until })), { onConflict: 'item_id,kind' });
  if (error) return 'We could not save that. Try again.';
  refresh();
}

const input = z.object({
  kind,
  decisions: z.array(z.object({ id: z.string().uuid(), choice: z.enum(['store', 'active', 'donated', 'sold', 'later', 'keep']), tag: z.string().max(80).optional() })).min(1).max(500),
  storeTag: z.string().max(80).optional(),
  addTag: z.string().max(80).optional(),
  removeTags: z.array(z.string().max(80)).max(50).default([]),
});

/**
 * Saves a sorting: new statuses (Stored, Active, Donated, Sold), Remind me later and Keep them stored as snoozes, a tag on
 * what was stored, and tags added or removed on what was taken out. Returns what changed, for Undo.
 */
export async function applySort(raw: unknown): Promise<{ error: string } | { undo: SortUndo }> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { error: 'Something was missing. Try again.' };
  const v = parsed.data;
  const ctx = await getContext();
  const allIds = [...new Set(v.decisions.map((d) => d.id))];
  const { data: rows } = await ctx.supabase.from('inventory_items').select('id, status').eq('owner_id', ctx.user.id).in('id', allIds);
  const before = new Map(((rows ?? []) as { id: string; status: string }[]).map((r) => [r.id, r.status]));
  if (before.size !== allIds.length) return { error: 'Some of those pieces could not be found.' };
  const undo: SortUndo = { statuses: [], tags: [], snoozed: [] };

  const STATUS: Record<string, string> = { store: 'stored', active: 'active', donated: 'donated', sold: 'sold' };
  for (const [choice, status] of Object.entries(STATUS)) {
    const list = v.decisions.filter((d) => d.choice === choice && before.get(d.id) !== status).map((d) => d.id);
    if (!list.length) continue;
    const { error } = await ctx.supabase.from('inventory_items').update({ status }).in('id', list);
    if (error) return { error: limitMessage(error) ?? 'We could not update those pieces. Try again.' };
    undo.statuses.push(...list.map((id) => ({ id, status: before.get(id)! })));
  }

  const snooze = (choice: string, days: number) => v.decisions.filter((d) => d.choice === choice).map((d) => ({ item_id: d.id, kind: v.kind, until: new Date(Date.now() + days * DAY).toISOString() }));
  const snoozes = [...snooze('later', REMIND_DAYS), ...snooze('keep', KEEP_DAYS)];
  if (snoozes.length) {
    const { error } = await ctx.supabase.from('item_snoozes').upsert(snoozes, { onConflict: 'item_id,kind' });
    if (error) console.error('Snoozes could not be saved', error);
    else undo.snoozed.push(...snoozes.map((s) => ({ id: s.item_id, kind: v.kind })));
  }

  // Tags: one on what was stored; added to or taken off what came out.
  const tag = (t?: string) => (t ? cleanTag(t).slice(0, MAX_TAG_LENGTH).trim() : '');
  const addTag = tag(v.addTag);
  const remove = v.removeTags.map((t) => t.toLowerCase());
  const stored = v.decisions.filter((d) => d.choice === 'store').map((d) => d.id);
  const out = v.decisions.filter((d) => d.choice === 'active').map((d) => d.id);
  // Each stored batch may carry its own tag (one box, then another); storeTag is the older single tag.
  const tagOf = new Map(v.decisions.filter((d) => d.choice === 'store').map((d) => [d.id, tag(d.tag ?? v.storeTag)]));
  if ([...tagOf.values()].some(Boolean) || ((addTag || remove.length) && out.length)) {
    const { byItem } = await loadTags(ctx, [...stored, ...out]);
    const entries: { item: string; tags: string[] }[] = [];
    const has = (list: string[], t: string) => list.some((x) => x.toLowerCase() === t.toLowerCase());
    for (const id of stored) {
      const t = tagOf.get(id);
      const now = byItem.get(id) ?? [];
      if (t && !has(now, t)) entries.push({ item: id, tags: [...now, t] });
    }
    if (addTag || remove.length) for (const id of out) {
      const now = byItem.get(id) ?? [];
      const next = [...now.filter((x) => !remove.includes(x.toLowerCase())), ...(addTag && !has(now, addTag) ? [addTag] : [])];
      if (next.length !== now.length || next.some((x, k) => x !== now[k])) entries.push({ item: id, tags: next });
    }
    if (entries.length) {
      if (!(await saveTags(ctx, entries))) return { error: 'The pieces were updated, but their tags could not be saved.' };
      undo.tags.push(...entries.map((e) => ({ item: e.item, tags: byItem.get(e.item) ?? [] })));
    }
  }
  refresh();
  return { undo };
}

const undoInput = z.object({
  statuses: z.array(z.object({ id: z.string().uuid(), status: z.enum(['active', 'stored', 'daycare', 'outgrown', 'donated', 'sold']) })).max(500),
  tags: z.array(z.object({ item: z.string().uuid(), tags: z.array(z.string().max(80)).max(20) })).max(500),
  snoozed: z.array(z.object({ id: z.string().uuid(), kind })).max(500),
});

/** Puts a sorting back: earlier statuses and tags, and no snoozes from it. */
export async function undoSort(raw: unknown): Promise<string | undefined> {
  const parsed = undoInput.safeParse(raw);
  if (!parsed.success) return 'That could not be undone.';
  const u = parsed.data;
  const ctx = await getContext();
  // Old "outgrown" statuses come back as Stored.
  const byStatus = new Map<string, string[]>();
  for (const s of u.statuses) { const st = s.status === 'outgrown' ? 'stored' : s.status; byStatus.set(st, [...(byStatus.get(st) ?? []), s.id]); }
  for (const [status, list] of byStatus) {
    const { error } = await ctx.supabase.from('inventory_items').update({ status }).eq('owner_id', ctx.user.id).in('id', list);
    if (error) return limitMessage(error) ?? 'That could not be undone. Try again.';
  }
  if (u.tags.length && !(await saveTags(ctx, u.tags))) return 'The pieces were put back, but not their tags.';
  for (const k of ['sort', 'unpack'] as const) {
    const list = u.snoozed.filter((s) => s.kind === k).map((s) => s.id);
    if (list.length) await ctx.supabase.from('item_snoozes').delete().eq('kind', k).in('item_id', list);
  }
  refresh();
}

export interface CleanupData {
  outgrown: SortPrompt | null;
  unpack: SortPrompt | null;
  /** Everything still with the family, for "Anything else". */
  items: PickItem[];
  tags: string[];
  /** Each piece's tags, for grouping by tag. */
  tagsOf: Record<string, string[]>;
  groups: { id: string; name: string }[];
  sizes: { order: number; name: string }[];
  /** Child names by id, for fit pills ("Next for Georgie"). */
  kidNames: Record<string, string>;
  /** Free, one child: one quiet line that Premium hands pieces down. */
  premiumHint: boolean;
}

/** Everything Closet cleanup shows, loaded when it opens (pieces waiting on Remind me later included). */
export async function loadCleanup(): Promise<CleanupData | { error: string }> {
  try {
    const ctx = await getContext();
    const h = await loadHousehold(ctx);
    const prompts = await loadSortPrompts(ctx, h, { includeSnoozed: true });
    const kept = h.rows.filter((r) => ['active', 'stored', 'daycare'].includes(String(r.status ?? 'active')));
    const [items, { tags, byItem }] = await Promise.all([pickItems(ctx, kept), loadTags(ctx, kept.map((r) => r.id))]);
    return {
      outgrown: prompts.find((p) => p.kind === 'sort') ?? null,
      unpack: mergeUnpack(prompts),
      items,
      tags: tags.map((t) => t.name),
      tagsOf: Object.fromEntries([...byItem.entries()]),
      groups: ctx.groups.map((g) => ({ id: g.id, name: g.name })),
      sizes: ctx.sizes.map((z) => ({ order: z.sort_order, name: sizeName(z) })),
      kidNames: Object.fromEntries(ctx.children.map((c) => [c.id, c.name])),
      premiumHint: !ctx.plan.premium && prompts.some((p) => p.kind === 'sort'),
    };
  } catch (e) {
    console.error('Closet cleanup could not load', e);
    return { error: 'Closet cleanup could not load. Try again.' };
  }
}

/** Pieces waiting to be sorted (not on Remind me later), for the badge on the Closet's box. */
export async function cleanupCount(): Promise<number> {
  try {
    const ctx = await getContext();
    const prompts = await loadSortPrompts(ctx, await loadHousehold(ctx));
    return prompts.reduce((t, p) => t + p.questions.reduce((u, q) => u + q.pieces.length, 0), 0);
  } catch {
    return 0;
  }
}

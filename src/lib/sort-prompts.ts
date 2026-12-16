import type { Ctx } from '@/lib/context';
import type { InventoryItem } from '@/lib/domain';
import { canWear, whoCanWear, type Kid } from '@/lib/domain';
import type { loadHousehold } from '@/lib/household-data';
import { pickItems, type PickItem } from '@/lib/outfit-data';
import { loadTags } from '@/lib/tags';
import type { SortOption, SortPiece, SortPrompt, SortQuestion } from '@/lib/sort-types';

type Household = Awaited<ReturnType<typeof loadHousehold>>;

/** A piece nobody wears now goes to sorting only when its next wearer is more than two months away (else it stays out). */
export const PACK_AFTER_DAYS = 60;
/** Stored pieces come up for unpacking within a month of a child's next size (size dates come in whole months). */
export const UNPACK_WITHIN_DAYS = 31;

const short = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
const month = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
const and = (n: string[]) => (n.length <= 2 ? n.join(' and ') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`);
const count = (list: readonly { quantity: number }[]) => list.reduce((t, i) => t + i.quantity, 0);
const pieces = (n: number, what = 'piece') => `${n} ${what}${n === 1 ? '' : 's'}`;

const GONE: SortOption[] = [
  { value: 'donated', label: 'Donate', sub: 'Giving to family or friends too. Stays in the closet history' },
  { value: 'sold', label: 'Sell', sub: 'Stays in the closet history' },
];
const LATER: SortOption = { value: 'later', label: 'Remind me later', sub: 'They stay as they are; we’ll ask again in 7 days' };

/**
 * The household's sorting prompts, for Home's To do and Settings:
 * - sort: pieces in use that nobody fits now (outgrown, or bought ahead), split by who will wear them next (store for them)
 *   and pieces nobody here will wear (store, donate or sell);
 * - unpack: stored pieces that fit a child now or within a month of their next size.
 * Pieces snoozed with Remind me later are left out until their date, so new pieces bring a prompt back sooner.
 */
export async function loadSortPrompts(ctx: Ctx, h: Household, { includeSnoozed = false } = {}): Promise<SortPrompt[]> {
  const kids = ctx.kids;
  if (!kids.some((k) => k.from !== null)) return [];
  const { data: snoozeRows, error } = await ctx.supabase.from('item_snoozes').select('item_id, kind').gt('until', new Date().toISOString());
  if (error) console.error('Snoozes could not be read', error);
  // Closet cleanup shows everything; the reminders leave out what is waiting on Remind me later.
  const snoozed = new Set(includeSnoozed ? [] : ((snoozeRows ?? []) as { item_id: string; kind: string }[]).map((s) => `${s.kind}:${s.item_id}`));
  const nameOf = (id: string) => ctx.children.find((c) => c.id === id)?.name ?? '';
  const startOf = (kidId: string, size: number) => h.spans.get(kidId)?.[size]?.start;
  const daysUntil = (iso: string | undefined) => (iso ? (new Date(`${iso}T00:00:00Z`).getTime() - Date.now()) / 86400000 : null);
  const label = (o: number) => ctx.sizeByOrder.get(o)?.label ?? '';
  const sizesOf = (list: readonly InventoryItem[]) => [...new Set(list.map((i) => i.fitTo).filter((o): o is number => o !== null))].sort((a, b) => a - b).map(label).filter(Boolean).join(', ');
  // When a child grows into a piece: the first size of it above what they wear now.
  const growsIn = (k: Kid, i: InventoryItem) => startOf(k.id, Math.max(i.fitFrom ?? 0, (k.to ?? k.from ?? 0) + 1));

  // Sorting: in use, nobody fits it now, and someone has outgrown it (pieces only bought ahead stay as they are).
  const sortItems: { i: InventoryItem; next: Kid[] }[] = [];
  for (const i of h.items) {
    if (i.status !== 'active' || i.fitFrom === null || i.fitTo === null || snoozed.has(`sort:${i.id}`)) continue;
    const w = whoCanWear(i, kids);
    if (w.now.length || !w.past.length) continue;
    // Next: whoever gets there first (twins together).
    const top = w.later.length ? Math.max(...w.later.map((k) => k.from ?? 0)) : null;
    const next = top === null ? [] : w.later.filter((k) => (k.from ?? 0) === top);
    if (next.length && next.some((k) => { const d = daysUntil(growsIn(k, i)); return d !== null && d <= PACK_AFTER_DAYS; })) continue;
    sortItems.push({ i, next });
  }

  // Unpacking: stored pieces that fit a child now, or their next size within a month.
  const unpackBy = new Map<string, { kids: Kid[]; when: string | null; items: InventoryItem[] }>();
  const taken = new Set<string>();
  for (const k of kids) {
    if (k.from === null) continue;
    const to = k.to ?? k.from;
    const nextStart = startOf(k.id, to + 1);
    const soon = daysUntil(nextStart);
    const list = h.items.filter((i) => i.status === 'stored' && i.fitFrom !== null && i.fitTo !== null && !snoozed.has(`unpack:${i.id}`) && !taken.has(i.id)
      && canWear(k.wears, i.gender)
      && ((i.fitFrom <= to && i.fitTo >= k.from!) || (soon !== null && soon <= UNPACK_WITHIN_DAYS && i.fitFrom <= to + 1 && i.fitTo >= to + 1)));
    if (!list.length) continue;
    const now = list.every((i) => i.fitFrom! <= to && i.fitTo! >= k.from!);
    const ids = list.map((i) => i.id).sort().join(',');
    const same = unpackBy.get(ids);
    if (same) same.kids.push(k);
    else unpackBy.set(ids, { kids: [k], when: now ? null : (nextStart ?? null), items: list });
  }
  for (const g of unpackBy.values()) g.items.forEach((i) => taken.add(i.id));

  const all = [...sortItems.map((x) => x.i), ...[...unpackBy.values()].flatMap((g) => g.items)];
  if (!all.length) return [];
  const rows = h.rows.filter((r) => all.some((i) => i.id === r.id));
  const [picks, { byItem }] = await Promise.all([pickItems(ctx, rows), loadTags(ctx, rows.map((r) => r.id))]);
  const pickOf = new Map<string, PickItem>(picks.map((p) => [p.id, p]));
  const groupName = new Map(ctx.groups.map((g) => [g.id, g.name]));
  const piece = (i: InventoryItem, note?: string, who?: string): SortPiece => {
    const p = pickOf.get(i.id);
    return {
      item: { id: i.id, name: p?.name ?? 'Item', photoUrl: p?.photoUrl ?? null, cutout: p?.cutout ?? false, icon: p?.icon ?? 'other', sizeText: p?.sizeText ?? null, typeName: p?.typeName ?? 'Item' },
      tags: byItem.get(i.id) ?? [],
      note,
      sizeOrder: i.fitFrom,
      sizeLabel: i.fitFrom !== null ? label(i.fitFrom) : undefined,
      groupName: p ? groupName.get(p.groupId) : undefined,
      who,
    };
  };
  const prompts: SortPrompt[] = [];

  if (sortItems.length) {
    // One question per next wearer (earliest first), then pieces nobody here will wear.
    const groups = new Map<string, { next: Kid[]; items: InventoryItem[] }>();
    for (const x of sortItems) {
      const key = x.next.map((k) => k.id).sort().join(',');
      groups.set(key, { next: x.next, items: [...(groups.get(key)?.items ?? []), x.i] });
    }
    const questions: SortQuestion[] = [];
    for (const [key, g] of [...groups.entries()].sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : 0))) {
      const n = count(g.items);
      if (key) {
        const who = and(g.next.map((k) => k.name));
        const first = g.items.map((i) => growsIn(g.next[0], i)).filter((d): d is string => Boolean(d)).sort()[0];
        questions.push({
          id: `next:${key}`,
          title: `${pieces(n)} will fit ${who}${first ? ` in ${month(first)}` : ' later'}`,
          pieces: g.items.map((i) => { const d = growsIn(g.next[0], i); return piece(i, `${who}${d ? ` · ${short(d)}` : ''}`, `Next for ${who}`); }),
          options: [
            { value: 'store', label: `Store for ${who}`, sub: `Still counted toward ${who}’s goals` },
            { value: 'active', label: 'Keep using them now', sub: 'Leave them as they are, in use' },
            ...GONE, LATER,
          ],
          initial: 'store',
          tag: `${sizesOf(g.items)} · for ${who}`,
        });
      } else {
        const solo = kids.length === 1 ? kids[0].name : null;
        questions.push({
          id: 'none',
          title: solo ? `${solo} has outgrown ${pieces(n)}` : `${pieces(n)} won’t fit anyone here`,
          pieces: g.items.map((i) => piece(i, undefined, 'Nobody here')),
          options: [
            { value: 'store', label: 'Store them', sub: 'For a future baby, a friend, or keepsakes' },
            ...GONE,
            { value: 'active', label: 'Keep using them now', sub: 'Leave them as they are, in use' },
            LATER,
          ],
          initial: 'store',
          tag: `${sizesOf(g.items)} · stored`,
        });
      }
    }
    const n = count(sortItems.map((x) => x.i));
    const past = [...new Set(sortItems.flatMap((x) => whoCanWear(x.i, kids).past.map((k) => k.id)))];
    const outgrew = and(past.map(nameOf));
    const younger = [...new Set(sortItems.flatMap((x) => x.next.map((k) => k.name)))];
    prompts.push({
      key: 'sort',
      kind: 'sort',
      rowTitle: `Sort ${pieces(n)} ${outgrew} outgrew`,
      rowNote: younger.length ? `${groups.has('') ? 'Some' : n === 1 ? 'It' : 'They'} will fit ${and(younger)} later` : 'Store, donate or sell them',
      intro: past.map((id) => { const k = kids.find((x) => x.id === id)!; return `${k.name} wears ${label(k.from!)}${k.to !== null && k.to !== k.from ? `–${label(k.to)}` : ''} now`; }).join(' · '),
      questions,
      childIds: past,
    });
  }

  for (const g of unpackBy.values()) {
    const n = count(g.items);
    const who = and(g.kids.map((k) => k.name));
    const when = g.when ? ` in ${month(g.when)}` : ' now';
    prompts.push({
      key: `unpack:${g.kids.map((k) => k.id).sort().join(',')}`,
      kind: 'unpack',
      rowTitle: `Unpack ${pieces(n, 'stored piece')}`,
      rowNote: g.when ? `${who} move${g.kids.length === 1 ? 's' : ''} up around ${short(g.when)}` : `They fit ${who} now`,
      intro: g.when ? `${who} move${g.kids.length === 1 ? 's' : ''} to the next size around ${month(g.when)}` : `${who} ${g.kids.length === 1 ? 'is' : 'are'} in this size now`,
      questions: [{
        id: 'unpack',
        title: `${pieces(n, 'stored piece')} ${n === 1 ? 'fits' : 'fit'} ${who}${when}`,
        pieces: g.items.map((i) => piece(i, undefined, `For ${who}`)),
        options: [
          { value: 'active', label: 'Take them out', sub: 'They become active, ready to wear' },
          { value: 'keep', label: 'Keep them stored', sub: `Still counted toward ${who}’s goals; we won’t ask for 2 months` },
          ...GONE, LATER,
        ],
        initial: 'active',
      }],
      childIds: g.kids.map((k) => k.id),
    });
  }
  return prompts;
}

/** All the unpack prompts as one flow (a question per child or twins): "Unpack from storage" in Closet cleanup. */
export function mergeUnpack(prompts: readonly SortPrompt[]): SortPrompt | null {
  const list = prompts.filter((p) => p.kind === 'unpack');
  if (!list.length) return null;
  if (list.length === 1) return list[0];
  return {
    key: 'unpack',
    kind: 'unpack',
    rowTitle: 'Unpack from storage',
    rowNote: list.map((p) => p.rowNote).join(' · '),
    intro: list.map((p) => p.intro).join(' · '),
    questions: list.flatMap((p) => p.questions.map((q) => ({ ...q, id: `${p.key}:${q.id}` }))),
    childIds: [...new Set(list.flatMap((p) => p.childIds))],
  };
}

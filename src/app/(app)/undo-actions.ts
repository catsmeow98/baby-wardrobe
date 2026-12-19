'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getContext } from '@/lib/context';

/** What can be deleted with Undo: the delete runs here only once the Undo message has gone. */
export type UndoKind = 'measurement' | 'item' | 'outfit' | 'brand' | 'tag';

const TABLE: Record<UndoKind, string> = { measurement: 'measurements', item: 'inventory_items', outfit: 'outfits', brand: 'brands', tag: 'tags' };
const PAGES: Record<UndoKind, string[]> = {
  measurement: ['/forecast', '/dashboard', '/shopping'],
  item: ['/closet', '/dashboard', '/shopping', '/outfits'],
  outfit: ['/outfits'],
  brand: ['/brands', '/closet', '/forecast'],
  tag: ['/closet', '/settings'],
};

/** Deletes one row of the signed-in account's (row security keeps it to theirs). Returns an error to show, if any. */
export async function commitDelete(kind: unknown, id: unknown): Promise<{ error?: string }> {
  const k = z.enum(['measurement', 'item', 'outfit', 'brand', 'tag']).safeParse(kind);
  const i = z.string().uuid().safeParse(id);
  if (!k.success || !i.success) return { error: 'That could not be found.' };
  const ctx = await getContext();
  const { data, error } = await ctx.supabase.from(TABLE[k.data]).delete().eq('id', i.data).select('id');
  if (error || !data?.length) return { error: 'We could not delete that. Try again.' };
  PAGES[k.data].forEach((p) => revalidatePath(p));
  return {};
}

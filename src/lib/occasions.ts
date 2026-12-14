import type { Ctx } from './context';

/** What a new account's outfit occasions start as; each account renames, reorders and adds its own. */
export const DEFAULT_OCCASIONS = ['Daycare', 'Outing', 'Dressy', 'Photos'];
export interface Occasion { id: string; name: string; sort_order: number }

/** The account's outfit occasions, in order. Premium accounts with none yet get the defaults. */
export async function loadOccasions(ctx: Ctx): Promise<Occasion[]> {
  const read = async () => ((await ctx.supabase.from('outfit_occasions').select('id, name, sort_order').order('sort_order').order('created_at')).data ?? []) as Occasion[];
  const have = await read();
  if (have.length || !ctx.plan.premium) return have;
  await ctx.supabase.from('outfit_occasions').insert(DEFAULT_OCCASIONS.map((name, i) => ({ name, sort_order: i })));
  return read();
}

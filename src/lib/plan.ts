/**
 * Plans: free, a 14-day Premium trial, or Premium (see migration 29 and the plan doc). The database checks the free limits
 * when something new is added; the app uses this to show crowns and previews instead of letting people hit those errors.
 */
export type Tier = 'free' | 'trial' | 'premium';

export interface Plan {
  tier: Tier;
  /** Premium features are on: paid, or a trial that hasn't ended. */
  premium: boolean;
  /** Whole days left in a running trial, else null. */
  trialDaysLeft: number | null;
  /** The child that stays editable once Premium has ended (null = the first child added). */
  keptChildId: string | null;
}

export const FREE_LIMITS = { children: 1, items: 100, outfits: 0 } as const;
export const PRICE = { month: 5, year: 50 } as const;

/** What each plan gets you, said as results. One list for the landing page and Settings, so they never disagree. */
export const PLAN_PERKS = {
  free: {
    tagline: 'One child, always one size ahead',
    perks: [
      ['Shopping list for this size and the next', 'Know exactly what to buy before they outgrow what fits.'],
      ['Size forecast', 'See when they\u2019re likely to move up a size from their growth, with a reminder before each move.'],
      [`Closet for one child, up to ${FREE_LIMITS.items} pieces`, 'See what they have in each size, with photos, so you don\u2019t buy doubles.'],
      ['Cart', 'Add pieces to your cart as you shop, with a reminder to photograph new items after they arrive.'],
    ],
  },
  premium: {
    tagline: 'For siblings and planning further ahead',
    perks: [
      ['More than one child', 'Keep everyone in one closet. Kids in the same size at the same time can share a shopping list, and outgrown clothes count toward a younger child.'],
      ['Goals and shopping list for every size', 'Buy ahead on sales and out of season, sorted by when you\u2019ll need each piece.'],
      ['Unlimited closet', 'Room for packed-away bins and bags of hand-me-downs.'],
      ['Outfit builder', 'Mix and match pieces and see which outfits fit each child today.'],
      ['Shopping history', 'Look back at every order and store trip, with the pieces and photos from each.'],
    ],
  },
} as const;

export interface PlanRow { plan: Tier; trial_ends_at: string | null; paid_until: string | null; kept_child_id: string | null }

/** A plan from its row. No row (the database not updated yet) counts as Premium, so nothing locks by mistake. */
export function planFrom(row: PlanRow | null, now = Date.now()): Plan {
  if (!row) return { tier: 'premium', premium: true, trialDaysLeft: null, keptChildId: null };
  const trialLeft = row.trial_ends_at ? new Date(row.trial_ends_at).getTime() - now : -1;
  const paid = row.plan === 'premium' && (!row.paid_until || new Date(row.paid_until).getTime() > now);
  const trial = row.plan === 'trial' && trialLeft > 0;
  return {
    tier: paid ? 'premium' : trial ? 'trial' : 'free',
    premium: paid || trial,
    trialDaysLeft: trial ? Math.ceil(trialLeft / 86400000) : null,
    keptChildId: row.kept_child_id,
  };
}

/** Whether a child can be edited: always with Premium; on free, only the kept child (else the first one added). */
export function canEditChild(plan: Plan, childIds: readonly string[], childId: string): boolean {
  if (plan.premium) return true;
  const kept = plan.keptChildId && childIds.includes(plan.keptChildId) ? plan.keptChildId : childIds[0];
  return childId === kept;
}

/** A free limit hit in the database comes back as its own message ("Free accounts hold 100 closet items…"). */
export const limitMessage = (e: { message?: string; hint?: string } | null | undefined): string | null =>
  e?.hint?.startsWith('premium:') || e?.message?.includes('Premium') ? e!.message ?? null : null;

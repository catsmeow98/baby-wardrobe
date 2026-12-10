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
      ['Know what to buy next', 'A shopping list for the size they wear now and the next one.'],
      ['See the next size coming', 'A growth forecast from their checkups, and reminders before each move up.'],
      ['Track one closet', `Up to ${FREE_LIMITS.items} pieces, with photos.`],
      ['Follow your orders', 'Check deliveries into the closet as they arrive.'],
    ],
  },
  premium: {
    tagline: 'For siblings and planning further ahead',
    perks: [
      ['Every child in one closet', 'Twins share one plan, and outgrown clothes count toward a younger child.'],
      ['Buy ahead on sales', 'Goals and lists for every size, sorted by when you need them.'],
      ['No closet limit', 'Room for packed-away bins and bags of hand-me-downs.'],
      ['Outfits', 'Mix and match pieces and see which outfits fit each child today.'],
      ['Shopping history', 'Every order and store trip, with the pieces and photos from each.'],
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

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

/** Each plan's one-line summary. */
export const PLAN_TAGLINE = { free: 'One child, always one size ahead', premium: 'For siblings and planning further ahead' } as const;

/**
 * What each plan gets you, for the comparison table on the landing page and in Settings: the feature (bold), how it helps,
 * then Free and Premium. true = included, false = not, text = how much.
 */
export const PLAN_FEATURES: readonly { feature: string; why: string; free: boolean | string; premium: boolean | string }[] = [
  { feature: 'Children', why: 'Kids in the same size at the same time can share a shopping list, and outgrown clothes count toward a younger child.', free: '1', premium: 'Unlimited' },
  { feature: 'Closet pieces', why: 'See what they have in each size, with photos, so you don\u2019t buy doubles. Premium has room for packed-away bins and hand-me-downs.', free: `Up to ${FREE_LIMITS.items}`, premium: 'Unlimited' },
  { feature: 'Shopping list and goals', why: 'Know exactly what to buy before they outgrow what fits. With every size, buy ahead on sales and out of season.', free: 'This size and next', premium: 'Every size' },
  { feature: 'Size forecast', why: 'See when they\u2019re likely to move up a size from their growth, with a reminder before each move.', free: true, premium: true },
  { feature: 'Cart', why: 'Add pieces as you shop, with a reminder to photograph new items after they arrive.', free: true, premium: true },
  { feature: 'Outfit builder', why: 'Mix and match pieces and see which outfits fit each child today.', free: false, premium: true },
  { feature: 'Shopping history', why: 'Look back at every order and store trip, with the pieces and photos from each.', free: false, premium: true },
];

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

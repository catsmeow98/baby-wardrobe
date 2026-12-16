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
/** Statuses that count toward the free closet limit: pieces still with the family (Donated and Sold are history). */
export const COUNTED_STATUSES = ['active', 'stored', 'daycare', 'outgrown'] as const;
/** Pieces toward the free limit, from rows with quantity and status. */
export const countedPieces = (rows: readonly { quantity?: number | null; status?: string | null }[]) =>
  rows.reduce((t, r) => t + ((COUNTED_STATUSES as readonly string[]).includes(r.status ?? 'active') ? (r.quantity ?? 1) : 0), 0);
export const PRICE = { month: 5, year: 50 } as const;

/** Each plan's one-line summary. */
export const PLAN_TAGLINE = { free: 'One child, always one size ahead', premium: 'For siblings and planning further ahead' } as const;

/**
 * What each plan gets you, for the comparison table on the landing page and in Settings: the feature (bold), how it helps,
 * then Free and Premium. true = included, false = not, text = how much.
 */
export const PLAN_FEATURES: readonly { feature: string; why: string; free: boolean | string; premium: boolean | string }[] = [
  { feature: 'Children', why: 'Share lists and hand-downs between siblings.', free: '1', premium: 'Unlimited' },
  { feature: 'Shopping list and goals', why: 'Know what to buy, and when.', free: 'Current and next size', premium: 'Every size up to 5T' },
  { feature: 'Closet pieces', why: 'Everything they own, with photos.', free: `Up to ${FREE_LIMITS.items}`, premium: 'Unlimited' },
  { feature: 'Outfit builder', why: 'See which outfits fit today.', free: false, premium: true },
  { feature: 'Shopping history', why: 'Every order and trip, with photos.', free: false, premium: true },
  { feature: 'Size forecast', why: 'When they\u2019ll move up, from their growth.', free: true, premium: true },
  { feature: 'Cart', why: 'Photo reminders when new items arrive.', free: true, premium: true },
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

/**
 * The one child shown on free when there are several: the kept child, else the first one added. null when every child
 * shows (Premium, or only one child). The others are hidden, not deleted, and come back with Premium.
 */
export function keptChildOf(plan: Plan, childIds: readonly string[]): string | null {
  if (plan.premium || childIds.length < 2) return null;
  return plan.keptChildId && childIds.includes(plan.keptChildId) ? plan.keptChildId : childIds[0];
}

/** Whether a child can be edited: always with Premium; on free, only the kept child (else the first one added). */
export function canEditChild(plan: Plan, childIds: readonly string[], childId: string): boolean {
  const kept = keptChildOf(plan, childIds);
  return kept === null || childId === kept;
}

/** A free limit hit in the database comes back as its own message ("Free accounts hold 100 closet items…"). */
export const limitMessage = (e: { message?: string; hint?: string } | null | undefined): string | null =>
  e?.hint?.startsWith('premium:') || e?.message?.includes('Premium') ? e!.message ?? null : null;

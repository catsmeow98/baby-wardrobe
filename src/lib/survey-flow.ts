/**
 * The goal survey as a list of screens. What is asked depends on the answers so far: the climate screen is skipped when the
 * person has a location. Each outfit question is asked in rounds before the next question: all of sleep, then day, then
 * dressy. A question's first round is every size; sizes taken out make up its next round, until every size is answered. A
 * round's screen is named for its first size. Seasonal
 * clothes for every size share one screen. Older surveys (no rounds) keep four screens per size. Screen ids are short and
 * safe to put in an address.
 */
import { OUTFIT_OCCASIONS, SURVEY_SIZES, normalizeGroups, type Occasion } from './domain/survey';

export type StepKind = 'laundry' | 'changes' | 'climate' | 'sizes' | Occasion | 'gear';

export interface FlowStep {
  id: string;
  kind: StepKind;
  /** The size a per-size screen is about. */
  size?: number;
}

export const SIZE_KINDS: readonly StepKind[] = ['sleep', 'day', 'dressy', 'gear'];

export const sizeStepId = (size: number, kind: StepKind): string => `s${size}_${kind}`;

export function buildSteps(sizes: readonly number[], opts: { hasLocation: boolean; groups?: Readonly<Record<Occasion, readonly (readonly number[])[]>>; fixedSizes?: boolean }): FlowStep[] {
  const steps: FlowStep[] = [{ id: 'laundry', kind: 'laundry' }, { id: 'changes', kind: 'changes' }];
  // No climate questions: without a location no weather is assumed (see suggest). fixedSizes: the sizes are already
  // chosen (the public shopping list plans the size now and the next), so there is no sizes screen.
  if (!opts.fixedSizes) steps.push({ id: 'sizes', kind: 'sizes' });
  const picked = [...new Set(sizes)].filter((s) => SURVEY_SIZES.includes(s)).sort((a, b) => a - b);
  if (opts.groups === undefined) {
    for (const size of picked) for (const kind of SIZE_KINDS) steps.push({ id: sizeStepId(size, kind), kind, size });
    return steps;
  }
  if (!picked.length) return steps;
  for (const occ of OUTFIT_OCCASIONS) for (const g of normalizeGroups(opts.groups[occ] ?? [], picked)) steps.push({ id: sizeStepId(g[0], occ), kind: occ, size: g[0] });
  steps.push({ id: 'gear', kind: 'gear' });
  return steps;
}

/** The screen to open on: the one asked for when it exists in this flow, otherwise the first. */
export function startStepId(raw: unknown, steps: readonly FlowStep[]): string {
  const v = Array.isArray(raw) ? raw[0] : raw;
  // Saved from the review page: back on the last screen, one Next from the review.
  if (v === 'end') return steps[steps.length - 1].id;
  return steps.some((s) => s.id === v) ? (v as string) : steps[0].id;
}

/** The first screen of the next size after this one, or null when it is the last size. */
export function nextSizeStart(steps: readonly FlowStep[], size: number): string | null {
  const later = steps.find((s) => s.size !== undefined && s.size > size);
  return later ? later.id : null;
}

/** The size before this one in the flow, or null for the first. */
export function previousSize(sizes: readonly number[], size: number): number | null {
  const picked = [...new Set(sizes)].sort((a, b) => a - b);
  const i = picked.indexOf(size);
  return i > 0 ? picked[i - 1] : null;
}

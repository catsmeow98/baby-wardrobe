/**
 * Goal survey. Turns answers about laundry, weather and daily routine into suggested goal quantities for every size
 * from newborn to 5T.
 *
 * Lifestyle answers (laundry, outfit changes, spare outfits, climate) apply to every size. What baby wears is answered
 * per size, because routines change as baby grows: swaddles give way to sleep sacks, shoes start once walking begins.
 * Sleep, day and dressy answers are lists of combinations, such as "long-sleeve bodysuit + bottoms + socks", each with
 * a days-per-week setting. Outerwear and seasonal clothing is a list of pieces, sized from the months the size covers.
 * A piece is either a built-in key (see CATEGORY_NAMES) or the id of one of the person's own item types.
 *
 * The multipliers, caps and weights below are my own starting guesses, not research. Treat them as a first draft to
 * tune with real parents.
 */
import { dominantClass } from './climate';

export type Season = 'spring' | 'summer' | 'fall' | 'winter';
export type Temp = 'hot' | 'warm' | 'mild' | 'cool' | 'cold';

/** Keys used inside the survey. Each maps to the name of a built-in category in the database. */
export const CATEGORY_NAMES = {
  sbs: 'Short-sleeve bodysuit',
  lsb: 'Long-sleeve bodysuit',
  top: 'Short-sleeve top',
  lst: 'Long-sleeve top',
  dshirt: 'Dress shirt',
  pants: 'Pants',
  shorts: 'Shorts',
  leggings: 'Leggings',
  skirt: 'Skirt',
  dpants: 'Dress pants',
  footy: 'Footy sleeper',
  footless: 'Footless sleeper',
  pjs: 'Pajama set',
  gown: 'Sleep gown',
  sack: 'Sleep sack',
  swaddle: 'Swaddle',
  romper: 'Romper',
  dress: 'Dress',
  ldress: 'Long-sleeve dress',
  lovr: 'Long overalls',
  sovr: 'Short overalls',
  set: 'Matching set',
  sweater: 'Sweater',
  cardigan: 'Cardigan',
  pullover: 'Pullover / hoodie',
  coat: 'Coat',
  jacket: 'Light jacket',
  bunting: 'Bunting',
  snowsuit: 'Snowsuit',
  socks: 'Socks',
  hat: 'Warm hat / beanie',
  sunhat: 'Sun hat',
  mittens: 'Mittens',
  bib: 'Bib',
  shoes: 'Shoes',
  booties: 'Booties',
  boots: 'Boots',
  swim: 'Swimsuit',
  rash: 'Rash guard',
} as const;
export type CatKey = keyof typeof CATEGORY_NAMES;
export const CAT_KEYS = Object.keys(CATEGORY_NAMES) as CatKey[];

/** The names shown on the combination chips. The same as the category names. */
export const CAT_LABELS: Record<CatKey, string> = CATEGORY_NAMES;

/** How the chips are grouped in the combination builder. */
export const CHIP_GROUPS: readonly { label: string; keys: readonly CatKey[] }[] = [
  { label: 'Bodysuits and tops', keys: ['sbs', 'lsb', 'top', 'lst', 'dshirt'] },
  { label: 'Bottoms', keys: ['pants', 'shorts', 'leggings', 'skirt', 'dpants'] },
  { label: 'Sleep', keys: ['footy', 'footless', 'pjs', 'gown', 'sack', 'swaddle'] },
  { label: 'Outfits', keys: ['romper', 'dress', 'ldress', 'lovr', 'sovr', 'set'] },
  { label: 'Outerwear', keys: ['sweater', 'cardigan', 'pullover', 'coat', 'jacket', 'bunting', 'snowsuit'] },
  { label: 'Accessories', keys: ['socks', 'hat', 'sunhat', 'mittens', 'bib'] },
  { label: 'Footwear', keys: ['shoes', 'booties', 'boots'] },
  { label: 'Swim', keys: ['swim', 'rash'] },
];

/* ---- how often: days per week ---- */
export type Freq = 'lt1' | '1-2' | '3-4' | '5-6' | '7';
export const FREQ: Record<Freq, { label: string; days: number }> = {
  lt1: { label: 'Less than once a week', days: 0.5 },
  '1-2': { label: '1 to 2 days', days: 1.5 },
  '3-4': { label: '3 to 4 days', days: 3.5 },
  '5-6': { label: '5 to 6 days', days: 5.5 },
  '7': { label: 'Every day', days: 7 },
};
// Listed by hand: an object puts the integer-like key '7' first.
export const FREQ_KEYS: readonly Freq[] = ['lt1', '1-2', '3-4', '5-6', '7'];
/** Links saved before the days-per-week scale used these words. */
const LEGACY_FREQ: Record<string, Freq> = { most: '7', some: '3-4', rare: '1-2' };

/** A piece is a built-in key or the id of one of the person's own item types. */
export type ItemKey = string;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isItemKey = (k: string): boolean => (CAT_KEYS as string[]).includes(k) || UUID.test(k);

export interface Combo {
  /** The pieces worn together, as in warm weather. */
  cats: ItemKey[];
  freq: Freq;
  /**
   * The same outfit in cool and cold months. Undefined: the usual cold-weather version of cats (long sleeves, pants, socks),
   * which follows cats as they change. Set once someone edits it; equal to cats when the outfit is the same all year.
   */
  cold?: ItemKey[];
}

/** A choice in a picker: what is stored, what it is called, and the item category it sits under. */
export interface PickOption {
  key: ItemKey;
  name: string;
  group: string;
}
export const defaultOptions = (): PickOption[] => CHIP_GROUPS.flatMap((g) => g.keys.map((k) => ({ key: k, name: CATEGORY_NAMES[k], group: g.label })));
/** Built-in pieces that depend on the weather, offered in the outerwear and seasonal question. */
export const GEAR_KEYS: readonly CatKey[] = ['coat', 'jacket', 'cardigan', 'pullover', 'bunting', 'snowsuit', 'mittens', 'hat', 'sunhat', 'swim', 'rash'];
export const defaultGearOptions = (): PickOption[] => defaultOptions().filter((o) => (GEAR_KEYS as readonly string[]).includes(o.key));

export type Occasion = 'sleep' | 'day' | 'dressy';
export const OCCASIONS: readonly (readonly [Occasion, string])[] = [
  ['sleep', 'What does baby wear to sleep?'],
  ['day', 'What does baby wear on an average day?'],
  ['dressy', 'What does baby wear for a dressy outfit?'],
];

/* ---- sizes ---- */
/** Size group orders covered by the survey: Newborn to 5T. */
export const SURVEY_SIZES: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** The sizes worth planning for: the current size and up, or all of them when there is no current size. */
/** The sizes to plan for to start with: the current size and the next one. */
export const defaultSizes = (current: number | null): number[] => {
  const list = SURVEY_SIZES.filter((x) => current === null || x >= current).slice(0, 2);
  return list.length ? list : [SURVEY_SIZES[SURVEY_SIZES.length - 1]];
};

/** Every size from the current one up, for "All sizes from now". */
export const laterSizes = (current: number | null): number[] => {
  const list = SURVEY_SIZES.filter((x) => current === null || x >= current);
  return list.length ? list : [SURVEY_SIZES[SURVEY_SIZES.length - 1]];
};

/* ---- lifestyle choices ---- */
export const CHANGES = {
  one: { label: '1', n: 1 },
  'one-two': { label: '1 to 2', n: 2 },
  'two-three': { label: '2 to 3', n: 3 },
  'three-plus': { label: '3 or more', n: 4 },
} as const;
export type ChangesKey = keyof typeof CHANGES;

/** Extra outfits on top of the laundry cycle, for daycare, grandparents' houses, blowouts and so on. */
export const SPARE = {
  none: { label: 'None', n: 0 },
  few: { label: 'A few (1 to 3)', n: 2 },
  several: { label: 'Several (4 to 6)', n: 5 },
  many: { label: 'A lot (7 or more)', n: 8 },
} as const;
export type SpareKey = keyof typeof SPARE;

/** How many nights one set of pajamas is worn before it goes in the wash. With the laundry gap this decides how many sets are needed. */
export const PJ_CHANGE = {
  daily: { label: 'Every night', days: 1 },
  '2-3': { label: 'Every 2–3 nights', days: 2.5 },
  '4-plus': { label: '4+ nights', days: 4 },
} as const;
export type PjKey = keyof typeof PJ_CHANGE;

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * A change for colder weather, on one outfit question: from is swapped for to. No from adds to; no to leaves from off.
 * Surveys saved before each outfit had its own cold version used these, one list for each outfit question.
 */
export interface Swap {
  from: ItemKey | null;
  to: ItemKey | null;
}

export interface StageAnswers {
  sleep: Combo[];
  day: Combo[];
  dressy: Combo[];
  /** Nights one set of pajamas is worn. */
  pj: PjKey;
  /** Outerwear and seasonal pieces baby will wear in this size. */
  gear: ItemKey[];
}
export interface Answers {
  laundry: number; // days between loads, 1 to 14
  changes: ChangesKey;
  spare: SpareKey;
  hot: boolean; // hot summers
  cold: boolean; // cold winters
  birthMonth: number; // 0 to 11, birth or due month. Decides which months and season each size falls in.
  sizes: number[]; // size orders to plan for, ascending
  /**
   * Rounds for each outfit question (sleep, day, dressy): sets of sizes answered together. A question's first round starts as
   * every size; sizes taken out move to its next round. A round's answers are kept on its first size. Undefined: every size has
   * its own answers (surveys saved before rounds).
   */
  groups?: Record<Occasion, number[][]>;
  /** How each calendar month feels at the person's location, January first. Set by the server from their settings, never from the link. */
  months?: readonly MonthClass[] | null;
  stages: Record<number, StageAnswers>; // answers for every size order, 0 to 10
}

const c = (freq: Freq, ...cats: CatKey[]): Combo => ({ cats, freq });

const cloneCombo = (y: Combo): Combo => ({ cats: [...y.cats], freq: y.freq, ...(y.cold ? { cold: [...y.cold] } : {}) });
export const cloneStage = (x: StageAnswers): StageAnswers => ({
  sleep: x.sleep.map(cloneCombo),
  day: x.day.map(cloneCombo),
  dressy: x.dressy.map(cloneCombo),
  pj: x.pj,
  gear: [...x.gear],
});

/** One outfit question's part of a size's answers: its outfits (with their cold versions), and for sleep the pajama changes. */
export const partText = (st: StageAnswers, occ: Occasion): string =>
  JSON.stringify([st[occ], occ === 'sleep' ? st.pj : null]);

/** to, with from's answers for one outfit question. */
export function copyPart(to: StageAnswers, from: StageAnswers, occ: Occasion): StageAnswers {
  const c = cloneStage(to);
  const f = cloneStage(from);
  c[occ] = f[occ];
  if (occ === 'sleep') c.pj = f.pj;
  return c;
}

/**
 * The usual cold-weather version of an outfit: each piece's usual cold version (short sleeves to long, shorts to pants, sun hat
 * to warm hat), and socks with daytime outfits unless the feet are already covered.
 */
export function usualCold(cats: readonly ItemKey[], occ: Occasion): ItemKey[] {
  const out = cats.map((k) => COLD_PAIR[k as CatKey] ?? k);
  if (occ === 'day' && !out.some((k) => k === 'footy' || k === 'socks' || k === 'booties')) out.push('socks');
  return [...new Set(out)];
}

/** An outfit as worn in cool and cold months. */
export const coldOf = (x: Combo, occ: Occasion): ItemKey[] => x.cold ?? usualCold(x.cats, occ);

/** Half as many days, for an outfit split into a warm and a cold one (together they cover the same week). */
const HALF_FREQ: Record<Freq, Freq> = { lt1: 'lt1', '1-2': '1-2', '3-4': '1-2', '5-6': '3-4', '7': '3-4' };

/**
 * Without weather swaps (Free, the public calculator), typical outfits follow the weather a size is worn in: warm months
 * only, the warm pieces; cold months only, the cold pieces; both, one of each at half the days. Every outfit is then the
 * same all year (cold = its own pieces).
 */
export function stageForWeather(st: StageAnswers, warm: boolean, cold: boolean): StageAnswers {
  const fit = (occ: Occasion) => st[occ].flatMap((x): Combo[] => {
    const c = coldOf(x, occ);
    if (samePieces(c, x.cats) || !cold) return [{ ...x, cold: [...x.cats] }];
    if (!warm) return [{ cats: [...c], freq: x.freq, cold: [...c] }];
    return [{ cats: [...x.cats], freq: HALF_FREQ[x.freq], cold: [...x.cats] }, { cats: [...c], freq: HALF_FREQ[x.freq], cold: [...c] }];
  }).slice(0, MAX_COMBOS);
  return { ...st, sleep: fit('sleep'), day: fit('day'), dressy: fit('dressy') };
}

/** The kinds of weather in these months: warm (or mild) and cold (cool, cold or mild). */
export function weatherKinds(monthIdx: readonly number[], hot = false, cold = false, table?: readonly MonthClass[] | null): { warm: boolean; cold: boolean } {
  const k = monthIdx.map((m) => monthClass(m, hot, cold, table));
  return { warm: k.some((x) => x === 'warm' || x === 'mild'), cold: k.some((x) => x === 'cool' || x === 'cold' || x === 'mild') };
}

/**
 * Free plan: no weather swaps, automatic or chosen. Every outfit counts the same pieces in every month; warm and cold outfits
 * are separate outfits the person adds.
 */
export function withoutSwaps(a: Answers): Answers {
  const stages = { ...a.stages };
  for (const size of Object.keys(stages).map(Number)) {
    const st = stages[size];
    stages[size] = { ...st, sleep: st.sleep.map((x) => ({ ...x, cold: [...x.cats] })), day: st.day.map((x) => ({ ...x, cold: [...x.cats] })), dressy: st.dressy.map((x) => ({ ...x, cold: [...x.cats] })) };
  }
  return { ...a, stages };
}

/** Whether two outfits have the same pieces, in any order. */
export const samePieces = (p: readonly ItemKey[], q: readonly ItemKey[]): boolean => p.length === q.length && p.every((k) => q.includes(k));

/** A combination's pieces in cold weather, after per-question swaps (how surveys were saved before outfits had their own). */
export function coldPieces(cats: readonly ItemKey[], swaps: readonly Swap[] = []): ItemKey[] {
  let out = [...cats];
  for (const w of swaps) {
    if (w.from && out.includes(w.from)) out = w.to ? out.map((k) => (k === w.from ? w.to! : k)) : out.filter((k) => k !== w.from);
    // An added piece: socks aren't added to an outfit with a footy sleeper, whose feet are already covered.
    else if (!w.from && w.to && !(w.to === 'socks' && out.includes('footy'))) out.push(w.to);
  }
  return [...new Set(out)];
}

/** The usual cold-weather version of a piece, offered first when swapping. */
export const COLD_PAIR: Partial<Record<CatKey, CatKey>> = {
  sbs: 'lsb', top: 'lst', shorts: 'pants', skirt: 'leggings', dress: 'ldress', sovr: 'lovr', footless: 'footy', gown: 'footy', sunhat: 'hat',
};

/** The days a week a set of combinations covers, as a range, from each how-often range (less than once a week is 0 to 1). */
const FREQ_RANGE: Record<Freq, [number, number]> = { lt1: [0, 1], '1-2': [1, 2], '3-4': [3, 4], '5-6': [5, 6], '7': [7, 7] };
export function weekCover(combos: readonly Combo[]): { lo: number; hi: number; fits: boolean } {
  const lo = combos.reduce((t, x) => t + FREQ_RANGE[x.freq][0], 0);
  const hi = combos.reduce((t, x) => t + FREQ_RANGE[x.freq][1], 0);
  return { lo, hi, fits: lo <= 7 && hi >= 7 };
}

const sw = (from: CatKey | null, to: CatKey | null): Swap => ({ from, to });

/**
 * Typical routines, used as the starting point for each size and as a fallback when a section is left empty. Combinations
 * are the warm-weather version (short sleeves, shorts, no socks); each outfit's cold version is the usual one (usualCold).
 * Each question's days add up to a week.
 */
const TYPICAL: readonly StageAnswers[] = [
  { // Newborn and 0-3M: mostly sleepers, day and night; legs stay covered
    sleep: [c('7', 'footy', 'swaddle')],
    day: [c('5-6', 'footy'), c('1-2', 'sbs', 'pants')],
    dressy: [c('1-2', 'romper')],
    pj: '2-3', gear: [],
  },
  { // 3-6M and 6-9M: bodysuits
    sleep: [c('7', 'footy', 'sack')],
    day: [c('7', 'sbs', 'shorts')],
    dressy: [c('1-2', 'romper')],
    pj: '2-3', gear: [],
  },
  { // 9-12M: mostly bodysuits, a few tops
    sleep: [c('7', 'footy', 'sack')],
    day: [c('5-6', 'sbs', 'shorts'), c('1-2', 'top', 'shorts')],
    dressy: [c('1-2', 'romper')],
    pj: '2-3', gear: [],
  },
  { // 12-18M: half bodysuits, half tops
    sleep: [c('7', 'footy', 'sack')],
    day: [c('3-4', 'sbs', 'shorts'), c('3-4', 'top', 'shorts')],
    dressy: [c('1-2', 'romper')],
    pj: '2-3', gear: [],
  },
  { // 18-24M: toddler clothes, still footy sleepers at night (no sleep sack)
    sleep: [c('7', 'footy')],
    day: [c('7', 'top', 'shorts')],
    dressy: [c('1-2', 'set')],
    pj: '2-3', gear: [],
  },
  { // 2T to 5T: pajama sets at night
    sleep: [c('7', 'pjs')],
    day: [c('7', 'top', 'shorts')],
    dressy: [c('1-2', 'set')],
    pj: '2-3', gear: [],
  },
];
/** Which typical routine a size starts from: Newborn and 0-3M, 3-9M, 9-12M, 12-18M, 18-24M, then 2T to 5T. */
export const typicalBand = (size: number): number => (size <= 1 ? 0 : size <= 3 ? 1 : size === 4 ? 2 : size === 5 ? 3 : size === 6 ? 4 : 5);
export const typicalFor = (size: number): StageAnswers => cloneStage(TYPICAL[typicalBand(size)]);


/**
 * Answers copied from a sibling onto this child's: the sibling's laundry, outfit changes, spares, weather and rounds, with
 * this child's birth month and sizes. Every size gets outfits, so any size ticked later is filled too: the sibling's own
 * answers where they answered that size, else those of the sibling's nearest answered size with the same kind of routine
 * (a toddler's outfits are not a newborn's), else typical ones. Seasonal clothes are only kept where the sibling answered
 * the size, since they follow the months.
 */
export function copyAnswers(from: Answers, mine: Answers): Answers {
  const stages: Record<number, StageAnswers> = {};
  for (const s of SURVEY_SIZES) {
    // A size the sibling never answered starts from typical answers (the survey points them out), not a borrowed size.
    stages[s] = from.sizes.includes(s) ? cloneStage(effectiveStages(from)[s]) : typicalFor(s);
  }
  // Rounds: for each question, this child's sizes whose copied answers match (and share a kind of routine) go together.
  const sizes = [...mine.sizes].sort((p, q) => p - q);
  const groups = Object.fromEntries(OUTFIT_OCCASIONS.map((occ) => {
    const rounds: number[][] = [];
    for (const s of sizes) {
      const r = rounds.find((g) => typicalBand(g[0]) === typicalBand(s) && partText(stages[g[0]], occ) === partText(stages[s], occ));
      if (r) r.push(s); else rounds.push([s]);
    }
    return [occ, rounds];
  })) as Record<Occasion, number[][]>;
  return { ...from, birthMonth: mine.birthMonth, sizes, groups, stages };
}

const outfitsText = (st: StageAnswers) => JSON.stringify([st.sleep, st.day, st.dressy, st.pj]);

/**
 * The outfits each size is planned with. Sizes with their own answers (and every size, for older surveys) use them. The rest
 * follow the first size: its outfits when they were changed from the typical ones, else their own typical outfits (a newborn's
 * typical sleepers would not suit a toddler). Seasonal clothes are always each size's own.
 */
export function effectiveStages(a: Answers): Record<number, StageAnswers> {
  if (a.groups === undefined || !a.sizes.length) return a.stages;
  const out: Record<number, StageAnswers> = Object.fromEntries(Object.entries(a.stages).map(([k, v]) => [k, cloneStage(v)]));
  for (const occ of OUTFIT_OCCASIONS) {
    for (const g of normalizeGroups(a.groups[occ] ?? [], a.sizes)) {
      const lead = g[0];
      const changed = partText(a.stages[lead], occ) !== partText(typicalFor(lead), occ);
      for (const size of g.slice(1)) out[size] = copyPart(out[size], changed ? a.stages[lead] : typicalFor(size), occ);
    }
  }
  return out;
}

/** The outfit questions asked in rounds, in order. */
export const OUTFIT_OCCASIONS: readonly Occasion[] = ['sleep', 'day', 'dressy'];

/** Every question's rounds as one round of every size: how a new survey starts. */
export const allTogether = (sizes: readonly number[]): Record<Occasion, number[][]> =>
  Object.fromEntries(OUTFIT_OCCASIONS.map((o) => [o, [[...sizes].sort((x, y) => x - y)]])) as Record<Occasion, number[][]>;

/**
 * Where a survey starts: for each question, sizes whose typical answers are the same are answered together, and sizes with
 * different typical answers (newborn sleepers vs toddler tops, say) get a round of their own.
 */
export function typicalGroups(sizes: readonly number[], weatherOf?: (size: number) => string): Record<Occasion, number[][]> {
  const sorted = [...new Set(sizes)].sort((x, y) => x - y);
  return Object.fromEntries(OUTFIT_OCCASIONS.map((o) => {
    const rounds = new Map<string, number[]>();
    for (const x of sorted) {
      const t = typicalFor(x);
      // Without weather swaps (weatherOf given), sizes worn in different weather need different outfits: separate rounds.
      const sig = JSON.stringify([t[o], o === 'sleep' ? t.pj : null, weatherOf ? weatherOf(x) : null]);
      rounds.set(sig, [...(rounds.get(sig) ?? []), x]);
    }
    return [o, [...rounds.values()].sort((p, q) => p[0] - q[0])];
  })) as Record<Occasion, number[][]>;
}

/**
 * Rounds tidied against the sizes being planned: sizes no longer planned are dropped, sizes not in any round join the first,
 * empty rounds go, and rounds are in size order (each sorted).
 */
export function normalizeGroups(groups: readonly (readonly number[])[], sizes: readonly number[]): number[][] {
  const want = new Set(sizes);
  const seen = new Set<number>();
  const out = groups.map((g) => [...new Set(g)].filter((x) => want.has(x) && !seen.has(x) && (seen.add(x), true)).sort((x, y) => x - y)).filter((g) => g.length);
  const missing = [...want].filter((x) => !seen.has(x));
  if (missing.length) {
    if (out.length) out[0] = [...out[0], ...missing].sort((x, y) => x - y);
    else out.push([...missing].sort((x, y) => x - y));
  }
  return out.sort((x, y) => x[0] - y[0]);
}

export const defaultStages = (): Record<number, StageAnswers> => Object.fromEntries(SURVEY_SIZES.map((size) => [size, typicalFor(size)]));

export const defaultAnswers = (birthMonth = 0, sizes: readonly number[] = SURVEY_SIZES): Answers => ({
  laundry: 3,
  changes: 'one-two',
  spare: 'few',
  hot: false,
  cold: false,
  birthMonth,
  sizes: [...sizes],
  groups: typicalGroups(sizes),
  stages: defaultStages(),
});

/* ---- seasons ---- */
export const seasonOfMonth = (monthIndex: number): Season =>
  monthIndex === 11 || monthIndex < 2 ? 'winter' : monthIndex < 5 ? 'spring' : monthIndex < 8 ? 'summer' : 'fall';

/** Age in months at which a typical baby starts each size. A rough guide, used only to pick a season. */
const START_AGE = [0, 1, 3, 6, 9, 12, 18, 24, 30, 36, 48, 60];

/** The season baby is likely to wear a size, from the birth or due month. Assumes a month into the size. */
export const seasonForSize = (birthMonth: number, size: number): Season =>
  seasonOfMonth((((birthMonth + (START_AGE[size] ?? 36) + 1) % 12) + 12) % 12);

const MONTH_SHORT = MONTH_NAMES.map((m) => m.slice(0, 3));

export interface SizeWindow {
  startAge: number;
  endAge: number;
  /** "Age 3 to 6 months" */
  age: string;
  /** "July to September" */
  months: string;
  /** "Jul-Sep" */
  short: string;
  /** The calendar months (0 to 11) the size covers, in order. */
  monthIdx: number[];
  /** Where the months came from. Absent means the age-based guide. */
  source?: 'forecast';
}

/**
 * The ages (and so the calendar months) in which a typical baby wears a size, from the birth or due month.
 * A baby born in April wears Newborn in April and 0-3M in May and June. Real babies vary, so this is a guide.
 */
export function sizeWindow(birthMonth: number, size: number): SizeWindow {
  const startAge = START_AGE[size] ?? 36;
  const endAge = START_AGE[size + 1] ?? startAge + 6;
  const span = endAge - startAge;
  const month = (n: number) => (((birthMonth + n) % 12) + 12) % 12;
  const first = month(startAge);
  const last = month(endAge - 1);
  // Toddler sizes read better in years: "Age 2½ to 3 years".
  const yrs = (m: number) => `${Math.floor(m / 12)}${m % 12 === 6 ? '½' : ''}`;
  const age = startAge === 0
    ? `Birth to ${endAge} month${endAge === 1 ? '' : 's'}`
    : startAge >= 24 && startAge % 6 === 0 && endAge % 6 === 0 ? `Age ${yrs(startAge)} to ${yrs(endAge)} years` : `Age ${startAge} to ${endAge} months`;
  const monthIdx = Array.from({ length: Math.min(span, 12) }, (_, i) => month(startAge + i));
  if (span >= 12) return { startAge, endAge, age, months: 'All year', short: 'All year', monthIdx: Array.from({ length: 12 }, (_, i) => month(startAge + i)) };
  if (span === 1) return { startAge, endAge, age, months: MONTH_NAMES[first], short: MONTH_SHORT[first], monthIdx };
  return { startAge, endAge, age, months: `${MONTH_NAMES[first]} to ${MONTH_NAMES[last]}`, short: `${MONTH_SHORT[first]}-${MONTH_SHORT[last]}`, monthIdx };
}

/* ---- the engine ---- */
const MAX_GOAL = 99;

/** How a calendar month feels, for sizing outerwear and seasonal clothing. A hot summer widens warm, a cold winter widens cold. */
export type MonthClass = 'cold' | 'cool' | 'mild' | 'warm';
export function monthClass(month: number, hot = false, cold = false, table?: readonly MonthClass[] | null): MonthClass {
  if (table && table.length === 12) return table[((month % 12) + 12) % 12]; // the person's own weather, when they gave a location
  if (month === 11 || month < 2) return 'cold'; // December to February
  if (month >= 5 && month <= 7) return 'warm'; // June to August
  if (month === 2 || month === 3 || month === 9 || month === 10) return cold && (month === 2 || month === 10) ? 'cold' : 'cool'; // March, April, October, November
  return hot ? 'warm' : 'mild'; // May and September
}

/** The kinds of month each built-in piece is worn in. A piece not listed here has no season rule. */
const GEAR: Partial<Record<CatKey, readonly MonthClass[]>> = {
  coat: ['cold', 'cool'],
  jacket: ['cool', 'mild'],
  cardigan: ['cool', 'cold'], // cool-weather layers
  pullover: ['cool', 'cold'],
  bunting: ['cold'],
  snowsuit: ['cold'],
  mittens: ['cold'],
  hat: ['cold', 'cool'],
  sunhat: ['warm', 'mild'],
  swim: ['warm'],
  rash: ['warm'],
};
const CLASS_TEXT: Record<MonthClass, string> = { cold: 'cold', cool: 'cool', mild: 'mild', warm: 'warm' };

/**
 * How many of a seasonal piece to own. A piece that was chosen is always at least 1. It is 2 when it is in season for 3
 * or more months of the window (one is usually in the wash or drying), and 3 when it is in season for 5 or more.
 */
export function gearQty(monthsInSeason: number): number {
  if (monthsInSeason >= 5) return 3;
  return monthsInSeason >= 3 ? 2 : 1;
}

/** The built-in outerwear and seasonal pieces worth suggesting for a window: those in season for at least 2 of its months. */
export function suggestGear(monthIdx: readonly number[], size: number, hot = false, cold = false, table?: readonly MonthClass[] | null): CatKey[] {
  // Without a location the weather isn't known, so nothing is assumed: the person picks seasonal clothes themselves.
  if (!table || table.length !== 12) return [];
  const young = size <= 3;
  const classes = monthIdx.map((m) => monthClass(m, hot, cold, table));
  return GEAR_KEYS.filter((k) => {
    if (k === 'rash' || k === 'cardigan' || k === 'pullover') return false; // offered, but left for the person to choose
    if (k === 'bunting' && !young) return false;
    if (k === 'snowsuit' && young) return false;
    if (k === 'swim' && size < 2) return false;
    // In season for at least two of the months (or every month, for a size worn only a month, like Newborn).
    return classes.filter((x) => GEAR[k]!.includes(x)).length >= Math.min(2, classes.length);
  });
}

export interface Suggestion {
  key: ItemKey;
  name: string;
  qty: number;
  why: string;
  /** The reason in a few words ("7 for daytime, 4 for sleep"); empty when there's nothing to add. */
  short?: string;
  /** Worn only in cool and cold months (a cold-weather swap). */
  cold?: boolean;
  /** The outfits this piece is counted for: the pieces worn together, how many sets, and in what weather. */
  outfits?: OutfitUse[];
}

export interface OutfitUse {
  occ: Occasion;
  /** The outfit's pieces as worn in that weather (its cold version in cold weather). */
  pieces: ItemKey[];
  /** How many of this piece the outfit accounts for. */
  n: number;
  weather: 'all' | 'warm' | 'cold';
}
/** On a typical list, pieces shown as one line each: sleeve length, pants or shorts and the dressy outfit are left to the parent. */
const SIMPLE_LINES: readonly { keys: readonly CatKey[]; name: string; why: string }[] = [
  { keys: ['sbs', 'lsb'], name: 'Bodysuit', why: 'Short or long sleeves, whatever suits your weather.' },
  { keys: ['top', 'lst'], name: 'Top', why: 'Short or long sleeves, whatever suits your weather.' },
  { keys: ['pants', 'shorts'], name: 'Pants or shorts', why: 'Whatever suits your weather.' },
  { keys: ['romper', 'set'], name: 'Dressy outfit', why: 'Whatever dressy means for your family.' },
];
const SLEEP_KEYS: readonly string[] = ['footy', 'footless', 'pjs', 'gown', 'sack', 'swaddle'];

/**
 * A size's suggestion as the typical (not yet tailored) list shows it: bodysuits, tops, pants or shorts and the dressy
 * outfit each on one line (counts added together), short notes, and no note where it would only repeat the routine
 * (socks, sleep things worn only at night). Counts are unchanged.
 */
export function simplifyRows(r: SizeSuggestion): SizeSuggestion {
  const rows: Suggestion[] = [];
  for (const x of shortNotes(r).rows) {
    const line = SIMPLE_LINES.find((l) => (l.keys as readonly string[]).includes(x.key));
    if (!line) { rows.push(x); continue; }
    const key = line.keys[0];
    const have = rows.find((y) => y.key === key);
    if (have) have.qty += x.qty;
    else rows.push({ ...x, key, name: line.name, why: line.why });
  }
  return { ...r, rows };
}

/**
 * The public list's short notes, for a tailored list too: a sleeper worn day and night says how many of each
 * ("7 for daytime, 3 for sleep."), outerwear and seasonal pieces keep their note, and everything else has none, since the
 * count follows the routine the parent just gave.
 */
export function shortNotes(r: SizeSuggestion): SizeSuggestion {
  return {
    ...r,
    rows: r.rows.map((x) => {
      if ((GEAR_KEYS as readonly string[]).includes(x.key)) return x;
      if (SLEEP_KEYS.includes(x.key)) {
        const day = /^(\d+) for \d+ daytime outfits/.exec(x.why)?.[1];
        const night = /(\d+) for sleep/.exec(x.why)?.[1];
        return { ...x, why: day && night ? `${day} for daytime, ${night} for sleep.` : '' };
      }
      return { ...x, why: '' };
    }),
  };
}

/**
 * An item name to go after a count: plural when the count isn't 1. Names already plural (pants, socks, leggings) stay;
 * "Pullover / hoodie" becomes "Pullovers / hoodies"; a person's own item types follow the same rules.
 */
export function pluralName(name: string, count: number): string {
  if (count === 1) return name;
  return name.split(' / ').map((part) => {
    const m = /^(.*?)(\w+)$/.exec(part);
    if (!m) return part;
    const [, head, word] = m;
    const lower = word.toLowerCase();
    if (/(ss|sh|ch|x|z)$/.test(lower)) return `${head}${word}es`;
    if (/s$/.test(lower)) return part;
    if (/[^aeiou]y$/.test(lower)) return `${head}${word.slice(0, -1)}ies`;
    return `${head}${word}s`;
  }).join(' / ');
}

export interface SizeSuggestion {
  size: number;
  window: SizeWindow;
  season: Season;
  /** The weather most of the size's months share, when a location is set. Null without one: no weather is assumed. */
  temp: Temp | null;
  rows: Suggestion[];
  notes: string[];
}

export const comboText = (combo: Combo, labels: Record<string, string> = {}): string =>
  combo.cats.map((k) => labels[k] ?? (k in CATEGORY_NAMES ? CATEGORY_NAMES[k as CatKey] : 'Item')).join(' + ');

/**
 * size is a size group order (0 to 10). season is the season in which baby is expected to wear that size. window says which
 * months that is (the age-based guide when omitted). labels names the person's own item types by key.
 */
export function suggest(a: Answers, size: number, season: Season, window?: SizeWindow, labels: Record<string, string> = {}): SizeSuggestion {
  const defaults = typicalFor(size);
  const win = window ?? sizeWindow(a.birthMonth, size);
  const notes: string[] = [];
  const L = a.laundry;
  const changes = CHANGES[a.changes].n;
  const spare = SPARE[a.spare].n;
  const classes = win.monthIdx.map((m) => monthClass(m, a.hot, a.cold, a.months));
  // With a location the weather label is the one most of the size's months share. Without, it follows the season and the climate answers.
  const known = Boolean(a.months && a.months.length === 12);
  const temp: Temp | null = known ? dominantClass(classes) : null;
  const nameOf = (k: string) => labels[k] ?? (k in CATEGORY_NAMES ? CATEGORY_NAMES[k as CatKey] : 'Item');

  const qty: Record<string, number> = {};
  const why: Record<string, string[]> = {};
  /** For the short reason: how many go to each kind of outfit, and whether every one is a cold-weather piece. */
  const parts: Record<string, { day: number; sleep: number; dressy: number; warm: boolean }> = {};
  const uses: Record<string, OutfitUse[]> = {};
  const add = (cat: string, n: number, w: string, occ?: Occasion, coldOnly = false, use?: Omit<OutfitUse, 'n'>) => {
    if (n <= 0) return;
    qty[cat] = (qty[cat] ?? 0) + n;
    (why[cat] ??= []).push(w);
    if (occ) {
      const p = (parts[cat] ??= { day: 0, sleep: 0, dressy: 0, warm: false });
      p[occ] += n;
      if (!coldOnly) p.warm = true;
    }
    if (use) (uses[cat] ??= []).push({ ...use, n });
  };
  /** The outfit as worn in the weather a piece is counted for. */
  const outfitFor = (x: Combo, occ: Occasion, when: string): Omit<OutfitUse, 'n'> => {
    let weather: OutfitUse['weather'] = when.includes('cold') ? 'cold' : when.includes('warm') ? 'warm' : 'all';
    // A piece in both versions, in a size worn in only one kind of weather: that weather, and that version.
    if (weather === 'all' && !samePieces(coldOf(x, occ), x.cats)) {
      if (share(warmM) === 0) weather = 'cold';
      else if (share(coldM) === 0) weather = 'warm';
    }
    return { occ, weather, pieces: weather === 'cold' ? coldOf(x, occ) : [...x.cats] };
  };

  /** Days per week of each combination, scaled down together if they add up to more than a week. */
  const scaled = (combos: Combo[]) => {
    const denom = Math.max(7, combos.reduce((t, x) => t + FREQ[x.freq].days, 0));
    return combos.map((x) => ({ x, days: (FREQ[x.freq].days / denom) * 7 }));
  };

  const st = a.stages[size] ?? defaults;

  // Weather: outfits are for warm months, and each has a version for cool and cold months. A mild month counts half to each.
  // A version worn for 2 months or more (or the whole size) needs a full rotation, because the laundry gap is the same in any
  // weather; a version worn for less gets part of one.
  const coldM = classes.filter((x) => x === 'cold' || x === 'cool').length + 0.5 * classes.filter((x) => x === 'mild').length;
  const warmM = classes.length - coldM;
  const full = Math.min(2, classes.length);
  const share = (m: number) => (m <= 0 ? 0 : m >= full ? 1 : m / full);
  // Months to the nearest half, worded for a sentence: "about half a month", "1 month", "2½ months".
  const monthsPhrase = (m: number) => {
    const r = Math.max(0.5, Math.round(m * 2) / 2);
    return r === 0.5 ? 'about half a month' : r === 1 ? '1 month' : `${Math.floor(r)}${r % 1 ? '½' : ''} months`;
  };
  /** Each piece of a combination with the share of a full rotation it needs, and when it is worn. */
  const pieces = (x: Combo, occ: Occasion): { cat: string; f: number; when: string }[] => {
    // The cold version follows the months each size is worn: local weather with a location, else the usual seasons.
    const cold = coldOf(x, occ);
    if (samePieces(cold, x.cats)) return x.cats.map((cat) => ({ cat, f: 1, when: '' }));
    const all = [...new Set([...x.cats, ...cold])];
    return all.map((cat) => {
      const w = x.cats.includes(cat);
      const k = cold.includes(cat);
      if (w && k) return { cat, f: 1, when: '' };
      return w
        ? { cat, f: share(warmM), when: ` in warm weather, ${monthsPhrase(warmM)}` }
        : { cat, f: share(coldM), when: ` in cool or cold weather, ${monthsPhrase(coldM)}` };
    });
  };

  /** Shares a total number of outfits across combinations by the days per week each is worn, and adds each piece. */
  const place = (combos: Combo[], total: number, label: string, occ: Occasion) => {
    for (const { x, days } of scaled(combos)) {
      const n = Math.max(1, Math.ceil((total * days) / 7));
      for (const { cat, f, when } of pieces(x, occ)) {
        if (f <= 0) continue;
        const k = Math.ceil(n * f);
        const m = k;
        add(cat, m, `${m} for ${label} (${comboText(x, labels)}, ${FREQ[x.freq].label.toLowerCase()}${when}).`, occ, when.includes('cold'), outfitFor(x, occ, when));
      }
    }
  };
  // An empty list means none: no goals for that kind of outfit in this size.
  const sleepCombos = st.sleep;
  if (!sleepCombos.length) notes.push('No sleep outfits for this size, so no sleep clothes are counted.');
  const dayCombos = st.day;
  if (!dayCombos.length) notes.push('No daytime outfits for this size, so no daytime clothes are counted.');

  const dayOutfits = Math.ceil(L * changes) + spare;
  place(dayCombos, dayOutfits, `${dayOutfits} daytime outfits`, 'day');

  // Pajamas: the nights worn between laundry loads, divided by nights per set, plus a set in the wash for anything worn often.
  const perSet = PJ_CHANGE[st.pj].days;
  for (const { x, days } of scaled(sleepCombos)) {
    const nights = (L * days) / 7;
    const sets = Math.max(1, Math.ceil(nights / perSet)) + (days >= 3.5 ? 1 : 0);
    for (const { cat, f, when } of pieces(x, 'sleep')) {
      if (f <= 0) continue;
      const k = Math.ceil(sets * f);
      const m = k;
      add(cat, m, `${m} for sleep (${comboText(x, labels)}, ${FREQ[x.freq].label.toLowerCase()}${when}): ${Math.max(1, Math.ceil(nights / perSet))} to wear between loads${days >= 3.5 ? ', plus 1 in the wash' : ''}.`, 'sleep', when.includes('cold'), outfitFor(x, 'sleep', when));
    }
  }

  // Dressy outfits: days per week over the laundry gap. Several outfit changes a day raise this by half as much as day clothes.
  const dressyFactor = 1 + (changes - 1) * 0.5;
  for (const { x, days } of scaled(st.dressy)) {
    const n = Math.max(1, Math.ceil(((days * L) / 7) * dressyFactor));
    for (const { cat, f, when } of pieces(x, 'dressy')) if (f > 0) add(cat, Math.ceil(n * f), `${Math.ceil(n * f)} for dressy outfits (${comboText(x, labels)}, ${FREQ[x.freq].label.toLowerCase()}${when}).`, 'dressy', when.includes('cold'), outfitFor(x, 'dressy', when));
  }

  // Outerwear and seasonal clothing: sized from how many months of this size's window the piece is in season. A chosen piece is at least 1.
  const ensure = (cat: string, n: number, w: string) => {
    if (n > (qty[cat] ?? 0)) {
      qty[cat] = n;
      why[cat] = [w];
      delete parts[cat];
      delete uses[cat];
    }
  };
  if (st.gear.length === 0) notes.push('No outerwear or seasonal clothing was chosen for this size.');
  for (const k of st.gear) {
    const profile = k in GEAR ? GEAR[k as CatKey] : undefined;
    if (!profile) {
      ensure(k, 1, 'You chose this. It has no season rule, so 1 is suggested.');
      continue;
    }
    if (!known) {
      // No location: no weather assumed, so 1 of each; the person adjusts for their seasons.
      ensure(k, 1, 'Add more to suit your weather.');
      continue;
    }
    const inSeason = classes.filter((x) => profile.includes(x)).length;
    const kinds = profile.map((x) => CLASS_TEXT[x]).join(' or ');
    ensure(
      k,
      gearQty(inSeason),
      inSeason === 0
        ? `You chose this, so at least 1, though ${win.months} has no ${kinds} months.`
        : `${inSeason} ${kinds} month${inSeason === 1 ? '' : 's'} in ${win.months}${gearQty(inSeason) === 1 && inSeason > 0 ? ': 1 is enough' : ''}.`,
    );
  }

  // Shoes only make sense once walking starts, whatever the combinations say.
  if (size <= 3) {
    if (qty.shoes || qty.boots) notes.push('Shoes and boots were left out: they are not needed before walking.');
    for (const k of ['shoes', 'boots'] as const) {
      qty[k] = 0;
      why[k] = ['Not needed before walking.'];
    }
  }

  const extra = Object.keys(qty).filter((k) => !(CAT_KEYS as string[]).includes(k));
  return {
    size,
    window: win,
    season,
    temp,
    notes,
    rows: [...CAT_KEYS, ...extra].map((key) => ({
      key,
      name: nameOf(key),
      qty: Math.min(MAX_GOAL, Math.max(0, Math.round(qty[key] ?? 0))),
      why: (why[key] ?? ['Not part of your answers.']).join(' '),
      ...(() => {
        const p = parts[key];
        if (!p || (size <= 3 && (key === 'shoes' || key === 'boots'))) return { short: why[key]?.length === 1 ? why[key][0] : '' };
        const bits = [p.day && `${p.day} for daytime`, p.sleep && `${p.sleep} for sleep`, p.dressy && `${p.dressy} for dressy`].filter(Boolean) as string[];
        if (bits.length === 1 && !p.sleep) bits[0] += ' outfits';
        return { short: bits.join(', '), cold: !p.warm, outfits: uses[key] ?? [] };
      })(),
    })),
  };
}

export function suggestAll(
  a: Answers,
  sizes: readonly number[],
  seasonOf: (size: number) => Season,
  windowOf?: (size: number) => SizeWindow | undefined,
  labels: Record<string, string> = {},
): SizeSuggestion[] {
  const e = { ...a, stages: effectiveStages(a) };
  return sizes.map((s) => suggest(e, s, seasonOf(s), windowOf?.(s), labels));
}

/* ---- reading and writing answers as a query string ---- */
const MAX_COMBOS = 6;
const MAX_PIECES = 8;
const MAX_GEAR = 12;

/** pieces~freq, then ~cold pieces when the cold version was edited ("-" for none). */
export const comboToString = (x: Combo): string => `${x.cats.join('.')}~${x.freq}${x.cold ? `~${x.cold.join('.') || '-'}` : ''}`;

export function parseCombo(s: string): Combo | null {
  const [pieces, raw = '7', coldRaw] = s.split('~');
  const freq = (FREQ_KEYS as string[]).includes(raw) ? (raw as Freq) : LEGACY_FREQ[raw];
  if (!freq) return null;
  const cats = [...new Set(pieces.split('.'))].filter(isItemKey).slice(0, MAX_PIECES);
  if (!cats.length) return null;
  if (coldRaw === undefined) return { cats, freq };
  return { cats, freq, cold: coldRaw === '-' ? [] : [...new Set(coldRaw.split('.'))].filter(isItemKey).slice(0, MAX_PIECES) };
}

export const stageKey = (size: number, occasion: Occasion): string => `z${size}_${occasion}`;
export const pjKey = (size: number): string => `z${size}_pj`;
export const gearKey = (size: number): string => `z${size}_gear`;
export const swapKey = (size: number, occasion: Occasion): string => `z${size}_${occasion}_cold`;
function parseSwap(s: string): Swap | null {
  const [f, t] = s.split('~');
  const from = f === '+' ? null : f;
  const to = t === '-' ? null : t;
  if ((from !== null && !isItemKey(from)) || (to !== null && !isItemKey(to)) || (from === null && to === null) || from === to) return null;
  return { from, to };
}

export function answersToParams(a: Answers): URLSearchParams {
  const p = new URLSearchParams({
    touched: '1',
    laundry: String(a.laundry),
    changes: a.changes,
    spare: a.spare,
    hot: a.hot ? 'yes' : 'no',
    cold: a.cold ? 'yes' : 'no',
    birth: String(a.birthMonth),
  });
  for (const size of a.sizes) p.append('size', String(size));
  if (a.groups !== undefined) for (const occ of OUTFIT_OCCASIONS) for (const g of normalizeGroups(a.groups[occ] ?? [], a.sizes)) p.append(`grp_${occ}`, g.join('.'));
  for (const size of a.sizes) {
    for (const [occ] of OCCASIONS) for (const x of a.stages[size][occ]) if (x.cats.length) p.append(stageKey(size, occ), comboToString(x));
    p.append(pjKey(size), a.stages[size].pj);
    for (const k of a.stages[size].gear) p.append(gearKey(size), k);
  }
  return p;
}

/**
 * Reads answers from a query string. Anything missing or invalid falls back to a default, numbers are clamped, and
 * unknown pieces are dropped. On the first visit (no "touched" field) the answers are the typical ones. Links saved before
 * the days-per-week scale are still understood: old how-often words are mapped, and the old single pajama answer ("pj")
 * is used for every size that has none of its own.
 */
/** Rounds from an address: one list per question, else (forms saved briefly in between) one list for all, else none. */
function readGroups(getAll: (k: string) => string[], sizes: number[], touched: boolean): Record<Occasion, number[][]> | undefined {
  const parse = (list: string[]) => list.map((g) => g.split('.').map(Number).filter((n) => SURVEY_SIZES.includes(n)));
  if (OUTFIT_OCCASIONS.some((o) => getAll(`grp_${o}`).length)) {
    return Object.fromEntries(OUTFIT_OCCASIONS.map((o) => [o, normalizeGroups(parse(getAll(`grp_${o}`)), sizes)])) as Record<Occasion, number[][]>;
  }
  let one: number[][] | null = null;
  if (getAll('grp').length) one = parse(getAll('grp'));
  else if (getAll('own').length || getAll('shared').length) one = [sizes.filter((x) => !getAll('own').map(Number).includes(x)), ...getAll('own').map((x) => [Number(x)])];
  if (one) return Object.fromEntries(OUTFIT_OCCASIONS.map((o) => [o, normalizeGroups(one!, sizes)])) as Record<Occasion, number[][]>;
  return touched ? undefined : typicalGroups(sizes);
}

export function parseAnswers(get: (k: string) => string | null, getAll: (k: string) => string[], fallbackBirthMonth = 0, fallbackSizes: readonly number[] = SURVEY_SIZES): Answers {
  const D = defaultAnswers(fallbackBirthMonth, fallbackSizes);
  const num = (k: string, d: number, lo: number, hi: number) => {
    const raw = get(k);
    const v = Number(raw);
    return raw !== null && raw !== '' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d;
  };
  const pick = <T extends string>(k: string, allowed: readonly T[], d: T): T => ((allowed as readonly string[]).includes(get(k) ?? '') ? (get(k) as T) : d);
  const pjKeys = Object.keys(PJ_CHANGE) as PjKey[];
  const touched = get('touched') !== null;
  const chosen = touched ? [...new Set(getAll('size').map(Number))].filter((n) => SURVEY_SIZES.includes(n)).sort((x, y) => x - y) : [];
  const sizes = chosen.length ? chosen : [...D.sizes];
  const stages = defaultStages();
  // A planned size reads exactly what was submitted (empty means empty). Sizes left out keep the typical answers.
  if (touched) {
    const legacyPj = pick('pj', pjKeys, 'daily');
    for (const size of sizes) {
      for (const [occ] of OCCASIONS) {
        stages[size][occ] = getAll(stageKey(size, occ))
          .slice(0, MAX_COMBOS)
          .map(parseCombo)
          .filter((x): x is Combo => x !== null);
      }
      // Saved with swaps for the whole question (before each outfit had its own cold version): each outfit gets its cold
      // version from them.
      for (const [occ] of OCCASIONS) {
        const old = getAll(swapKey(size, occ)).slice(0, MAX_PIECES * 2).map(parseSwap).filter((x): x is Swap => x !== null);
        if (old.length) stages[size][occ] = stages[size][occ].map((x) => (x.cold ? x : { ...x, cold: coldPieces(x.cats, old) }));
      }
      const pj = get(pjKey(size));
      stages[size].pj = (pjKeys as string[]).includes(pj ?? '') ? (pj as PjKey) : legacyPj;
      stages[size].gear = [...new Set(getAll(gearKey(size)))].filter(isItemKey).slice(0, MAX_GEAR);
    }
  }
  return {
    laundry: num('laundry', D.laundry, 1, 14),
    changes: pick('changes', Object.keys(CHANGES) as ChangesKey[], D.changes),
    spare: pick('spare', Object.keys(SPARE) as SpareKey[], D.spare),
    hot: get('hot') === 'yes',
    cold: get('cold') === 'yes',
    birthMonth: num('birth', D.birthMonth, 0, 11),
    sizes,
    // Rounds of sizes answered together (new surveys); a first visit is one round of every size; surveys saved before rounds
    // keep every size its own (but the short-lived "shared" form becomes rounds: the rest together, each "own" size alone).
    groups: readGroups(getAll, sizes, touched),
    stages,
  };
}

/**
 * Answers moved onto other sizes, in order: the first size answered goes to the first new size, and so on (the last one
 * answered fills any extra). Used when a parent changes the size their baby wears after tailoring the public list, so
 * their routine follows the baby instead of being dropped. Unchanged when the sizes are the same.
 */
export function moveAnswers(a: Answers, to: readonly number[]): Answers {
  const from = [...a.sizes].sort((x, y) => x - y);
  const target = [...to].sort((x, y) => x - y);
  if (!from.length || !target.length || from.join() === target.join()) return { ...a, sizes: target.length ? target : a.sizes };
  const stages = { ...a.stages };
  const map = new Map<number, number>();
  target.forEach((t, i) => {
    const src = from[Math.min(i, from.length - 1)];
    stages[t] = cloneStage(a.stages[src]);
    map.set(src, t);
  });
  const groups = a.groups === undefined ? undefined : (Object.fromEntries(OUTFIT_OCCASIONS.map((occ) => [
    occ,
    normalizeGroups((a.groups![occ] ?? []).map((g) => g.map((x) => map.get(x)).filter((x): x is number => x !== undefined)), target),
  ])) as Record<Occasion, number[][]>);
  return { ...a, sizes: target, stages, groups };
}

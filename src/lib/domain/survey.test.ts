import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CATEGORY_NAMES, CAT_KEYS, FREQ_KEYS, SURVEY_SIZES, answersToParams, comboToString, defaultAnswers, defaultSizes, defaultStages, gearQty, monthClass, parseAnswers,
  parseCombo, laterSizes, weekCover, copyAnswers, effectiveStages, normalizeGroups, typicalFor, coldPieces, coldOf, withoutSwaps, stageForWeather, weatherKinds, typicalGroups, simplifyRows, shortNotes, moveAnswers, pluralName, seasonForSize, seasonOfMonth, sizeWindow, suggest, suggestAll, suggestGear, type Answers, type Combo, type Freq,
} from './survey';

const base = (): Answers => defaultAnswers(0);
/** The old built-in calendar as a location's weather, for tests about weather. Without a location no weather is assumed. */
const TABLE = Array.from({ length: 12 }, (_, m) => monthClass(m));
const located = (a: Answers): Answers => ({ ...a, months: TABLE });
const qOf = (a: Answers, size: number, key: string, season: 'spring' | 'summer' | 'winter' | 'fall' = 'spring') =>
  suggest(a, size, season).rows.find((r) => r.key === key)?.qty ?? 0;
const combo = (freq: Freq, ...cats: string[]): Combo => ({ cats, freq });
const only = (a: Answers, size: number, occ: 'sleep' | 'day' | 'dressy', combos: Combo[]) => {
  // Worn the same all year unless a test gives a cold version.
  a.stages[size][occ] = combos.map((x) => ({ ...x, cold: x.cold ?? [...x.cats] }));
  return a;
};
const CUSTOM = '123e4567-e89b-42d3-a456-426614174000';

test('the survey covers newborn to 5T, and every size has its own answers', () => {
  assert.deepEqual([...SURVEY_SIZES], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(Object.keys(defaultStages()).map(Number), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('default sizes start at the current size', () => {
  assert.deepEqual(defaultSizes(null), [0, 1]);
  assert.deepEqual(defaultSizes(3), [3, 4]);
  assert.deepEqual(defaultSizes(9), [9, 10]);
  assert.deepEqual(defaultSizes(11), [10]);
  assert.deepEqual(laterSizes(3), [3, 4, 5, 6, 7, 8, 9, 10]);
});

test('size windows turn ages into calendar months from the birth month', () => {
  assert.equal(sizeWindow(3, 0).months, 'April');
  assert.equal(sizeWindow(3, 1).months, 'May to June');
  assert.equal(sizeWindow(3, 1).short, 'May-Jun');
  assert.equal(sizeWindow(3, 2).months, 'July to September');
  assert.equal(sizeWindow(3, 2).age, 'Age 3 to 6 months');
  assert.equal(sizeWindow(3, 0).age, 'Birth to 1 month');
  assert.equal(sizeWindow(9, 3).months, 'April to June');
  assert.equal(sizeWindow(0, 6).months, 'July to December');
  assert.equal(sizeWindow(0, 7).months, 'January to June');
  for (let i = 1; i < 8; i++) assert.equal(sizeWindow(5, i).startAge, sizeWindow(5, i - 1).endAge);
});

test('a window lists its calendar months', () => {
  assert.deepEqual(sizeWindow(3, 2).monthIdx, [6, 7, 8]); // July to September
  assert.deepEqual(sizeWindow(0, 6).monthIdx, [6, 7, 8, 9, 10, 11]);
  assert.equal(sizeWindow(0, 5).monthIdx.length, 6);
});

test('seasons come from the birth month and each size lands in a later season', () => {
  assert.deepEqual([0, 3, 6, 9, 11].map(seasonOfMonth), ['winter', 'spring', 'summer', 'fall', 'winter']);
  assert.equal(seasonForSize(6, 0), 'summer');
  assert.notEqual(seasonForSize(6, 0), seasonForSize(6, 3));
  assert.equal(seasonForSize(11, 0), 'winter');
});

test('the how-often scale is days per week', () => {
  assert.deepEqual([...FREQ_KEYS], ['lt1', '1-2', '3-4', '5-6', '7']);
});

test('every size gets a row for every built-in type, with whole numbers and a reason', () => {
  for (const r of suggestAll(base(), [...SURVEY_SIZES], () => 'spring')) {
    for (const k of CAT_KEYS) {
      const row = r.rows.find((x) => x.key === k)!;
      assert.ok(Number.isInteger(row.qty) && row.qty >= 0 && row.qty <= 99, `${k} ${r.size}`);
      assert.ok(row.why.length > 0);
    }
  }
});

test('pajama sets: every night, a set worn 2 to 3 nights, weekly laundry needs 4', () => {
  const a = only(base(), 3, 'sleep', [combo('7', 'footy')]);
  a.laundry = 7;
  a.stages[3].pj = '2-3';
  assert.equal(qOf(a, 3, 'footy'), 4); // 7 nights / 2.5 = 3, plus one in the wash
  a.stages[3].pj = 'daily';
  assert.equal(qOf(a, 3, 'footy'), 8); // a clean set every night, plus one
  a.stages[3].pj = '4-plus';
  assert.equal(qOf(a, 3, 'footy'), 3);
});

test('pajamas worn fewer nights a week need fewer sets, and no spare in the wash when rarely worn', () => {
  const a = only(base(), 3, 'sleep', [combo('1-2', 'pjs')]);
  a.laundry = 7;
  a.stages[3].pj = 'daily';
  assert.equal(qOf(a, 3, 'pjs'), 2); // 1.5 nights a week, 2 sets, no spare
  const b = only(base(), 3, 'sleep', [combo('lt1', 'pjs')]);
  b.laundry = 7;
  assert.equal(qOf(b, 3, 'pjs'), 1);
});

test('each size has its own pajama answer', () => {
  const a = base();
  a.laundry = 6;
  only(a, 2, 'sleep', [combo('7', 'pjs')]);
  only(a, 3, 'sleep', [combo('7', 'pjs')]);
  a.stages[2].pj = 'daily';
  a.stages[3].pj = '4-plus';
  assert.ok(qOf(a, 2, 'pjs') > qOf(a, 3, 'pjs'));
});

test('a combination adds one of each piece, so "bodysuit + pants + socks" produces all three', () => {
  const a = only(base(), 4, 'day', [combo('7', 'sbs', 'pants', 'socks')]);
  assert.equal(qOf(a, 4, 'sbs') > 0, true);
  assert.equal(qOf(a, 4, 'sbs'), qOf(a, 4, 'pants'));
  assert.equal(qOf(a, 4, 'sbs'), qOf(a, 4, 'socks'));
});

test('days per week shares outfits between combinations', () => {
  const a = only(base(), 4, 'day', [combo('7', 'sbs'), combo('1-2', 'top')]);
  assert.ok(qOf(a, 4, 'sbs') > qOf(a, 4, 'top'));
  const b = only(base(), 4, 'day', [combo('3-4', 'sbs')]);
  const c = only(base(), 4, 'day', [combo('7', 'sbs')]);
  assert.ok(qOf(b, 4, 'sbs') < qOf(c, 4, 'sbs')); // worn on fewer days, so fewer needed
});

test('combinations that add up to more than a week are scaled down together', () => {
  const a = only(base(), 4, 'day', [combo('7', 'sbs'), combo('7', 'top')]);
  const one = only(base(), 4, 'day', [combo('7', 'sbs')]);
  assert.ok(qOf(a, 4, 'sbs') + qOf(a, 4, 'top') < 2 * qOf(one, 4, 'sbs') + 2);
  assert.equal(qOf(a, 4, 'sbs'), qOf(a, 4, 'top'));
});

test('outfit changes, spare outfits and laundry frequency raise the totals', () => {
  const lo = only(base(), 4, 'day', [combo('7', 'sbs')]);
  const hi = only(base(), 4, 'day', [combo('7', 'sbs')]);
  hi.changes = 'three-plus';
  assert.ok(qOf(hi, 4, 'sbs') > qOf(lo, 4, 'sbs'));
  const spare = only(base(), 4, 'day', [combo('7', 'sbs')]);
  spare.spare = 'many';
  assert.ok(qOf(spare, 4, 'sbs') > qOf(lo, 4, 'sbs'));
  const laundry = only(base(), 4, 'day', [combo('7', 'sbs')]);
  laundry.laundry = 7;
  assert.ok(qOf(laundry, 4, 'sbs') > qOf(lo, 4, 'sbs'));
});

test('dressy outfits follow days per week and laundry gap, with at least one, and more changes a day raise them', () => {
  const a = only(base(), 4, 'dressy', [combo('lt1', 'dress')]);
  assert.equal(qOf(a, 4, 'dress'), 1);
  const b = only(base(), 4, 'dressy', [combo('7', 'dress')]);
  b.laundry = 7;
  b.changes = 'one';
  assert.equal(qOf(b, 4, 'dress'), 7);
  b.changes = 'three-plus';
  assert.ok(qOf(b, 4, 'dress') > 7);
  const none = only(base(), 4, 'dressy', []);
  assert.equal(qOf(none, 4, 'dress'), 0);
});

test('sleep sacks and swaddles follow the laundry like everything else', () => {
  const a = only(base(), 1, 'sleep', [combo('7', 'sack', 'swaddle')]);
  a.laundry = 14;
  assert.ok(qOf(a, 1, 'sack') > 3);
  assert.equal(qOf(a, 1, 'sack'), qOf(a, 1, 'swaddle'));
});

test('without a location no weather is assumed: no label, no gear suggestions, swaps left out, 1 of each seasonal piece', () => {
  const a = only(base(), 6, 'day', [combo('7', 'sbs')]);
  a.stages[6].gear = ['coat'];
  a.stages[6].swaps = { day: [{ from: 'sbs', to: 'lsb' }] };
  const win = { ...sizeWindow(0, 6), monthIdx: [5, 6, 7], months: 'June to August', short: 'Jun-Aug' };
  const r = suggest(a, 6, 'summer', win);
  assert.equal(r.temp, null);
  assert.equal(r.rows.find((x) => x.key === 'lsb')?.qty ?? 0, 0);
  assert.equal(r.rows.find((x) => x.key === 'coat')!.qty, 1); // no weather: 1 to start
  assert.deepEqual(suggestGear([11, 0, 1], 6), []);
});

test('needs change by stage: shoes only once walking', () => {
  const a = only(base(), 2, 'day', [combo('7', 'shoes')]);
  assert.equal(qOf(a, 2, 'shoes'), 0);
  const b = only(base(), 5, 'day', [combo('7', 'shoes')]);
  assert.ok(qOf(b, 5, 'shoes') > 0);
});

test('month classes: December to February cold, June to August warm, hot and cold climates widen them', () => {
  assert.deepEqual([11, 0, 1].map((m) => monthClass(m)), ['cold', 'cold', 'cold']);
  assert.deepEqual([5, 6, 7].map((m) => monthClass(m)), ['warm', 'warm', 'warm']);
  assert.equal(monthClass(10), 'cool');
  assert.equal(monthClass(10, false, true), 'cold');
  assert.equal(monthClass(8), 'mild');
  assert.equal(monthClass(8, true), 'warm');
});

test('gear quantities: at least 1, 2 for 3 months in season, 3 for 5', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(gearQty), [1, 1, 1, 2, 2, 3, 3]);
});

test('September to January: 2 light jackets, 2 coats, 1 snowsuit', () => {
  const a = base();
  const win = { ...sizeWindow(0, 6), monthIdx: [8, 9, 10, 11, 0], months: 'September to January', short: 'Sep-Jan' };
  a.stages[6].gear = ['coat', 'jacket', 'snowsuit'];
  const r = suggest(located(a), 6, 'fall', win);
  const q = (k: string) => r.rows.find((x) => x.key === k)!.qty;
  assert.equal(q('jacket'), 2);
  assert.equal(q('coat'), 2);
  assert.equal(q('snowsuit'), 1);
});

test('summer: swimsuits and a sun hat get 2, and a jacket chosen in a warm window still gets 1', () => {
  const a = base();
  const win = { ...sizeWindow(0, 6), monthIdx: [5, 6, 7], months: 'June to August', short: 'Jun-Aug' };
  a.stages[6].gear = ['swim', 'sunhat', 'jacket'];
  const r = suggest(located(a), 6, 'summer', win);
  const q = (k: string) => r.rows.find((x) => x.key === k)!.qty;
  assert.equal(q('swim'), 2);
  assert.equal(q('sunhat'), 2);
  assert.equal(q('jacket'), 1);
  assert.match(r.rows.find((x) => x.key === 'jacket')!.why, /at least 1/);
});

test('nothing is assumed: with no outerwear chosen there is none, and a note says so', () => {
  const a = base();
  const r = suggest(a, 6, 'winter');
  for (const k of ['coat', 'jacket', 'bunting', 'snowsuit', 'mittens', 'swim']) assert.equal(r.rows.find((x) => x.key === k)!.qty, 0, k);
  assert.ok(r.notes.some((n) => /outerwear/i.test(n)));
});

test('suggested gear follows the months and the size', () => {
  const winter = [11, 0, 1];
  assert.deepEqual(suggestGear(winter, 6, false, false, TABLE).sort(), ['coat', 'hat', 'mittens', 'snowsuit'].sort());
  assert.ok(suggestGear(winter, 1, false, false, TABLE).includes('bunting'));
  assert.ok(!suggestGear(winter, 1, false, false, TABLE).includes('snowsuit'));
  assert.ok(suggestGear([5, 6, 7], 6, false, false, TABLE).includes('swim'));
  assert.ok(!suggestGear([5, 6, 7], 1, false, false, TABLE).includes('swim'));
});

test('the person\'s own item types work in combinations, gear and results', () => {
  const a = only(base(), 4, 'day', [combo('7', 'sbs', CUSTOM)]);
  a.stages[4].gear = [CUSTOM];
  const labels = { [CUSTOM]: 'Poncho' };
  const r = suggest(a, 4, 'spring', undefined, labels);
  const row = r.rows.find((x) => x.key === CUSTOM)!;
  assert.equal(row.name, 'Poncho');
  assert.ok(row.qty >= 1);
  assert.match(row.why, /Poncho/);
});

test('an empty outfit list counts as none, with a note for sleep and daytime', () => {
  const a = base();
  a.stages[4].sleep = [];
  a.stages[4].day = [];
  a.stages[4].dressy = [];
  const r = suggest(a, 4, 'spring');
  assert.equal(r.notes.filter((n) => /no (sleep|daytime) clothes are counted/.test(n)).length, 2);
  for (const k of ['footy', 'sack', 'sbs', 'top', 'shorts', 'romper']) assert.equal(r.rows.find((x) => x.key === k)!.qty, 0, k);
});

test('combination strings round trip and reject bad input', () => {
  const x = combo('3-4', 'sbs', 'pants', CUSTOM);
  assert.deepEqual(parseCombo(comboToString(x)), x);
  assert.equal(parseCombo('nonsense~7'), null);
  assert.equal(parseCombo('sbs~nope'), null);
  assert.deepEqual(parseCombo('sbs.bogus.pants~7')!.cats, ['sbs', 'pants']);
});

test('old links still work: most, some and rare map to the new scale', () => {
  assert.equal(parseCombo('sbs~most')!.freq, '7');
  assert.equal(parseCombo('sbs~some')!.freq, '3-4');
  assert.equal(parseCombo('sbs~rare')!.freq, '1-2');
});

test('answers survive a trip through the query string', () => {
  const a = base();
  a.laundry = 5;
  a.hot = true;
  a.sizes = [2, 3];
  only(a, 2, 'sleep', [combo('5-6', 'pjs')]);
  a.stages[3].pj = '2-3';
  a.stages[3].gear = ['coat', CUSTOM];
  const p = answersToParams(a);
  const back = parseAnswers((k) => p.get(k), (k) => p.getAll(k));
  assert.equal(back.laundry, 5);
  assert.equal(back.hot, true);
  assert.deepEqual(back.sizes, [2, 3]);
  assert.deepEqual(back.stages[2].sleep, [{ ...combo('5-6', 'pjs'), cold: ['pjs'] }]);
  assert.equal(back.stages[3].pj, '2-3');
  assert.deepEqual(back.stages[3].gear, ['coat', CUSTOM]);
});

test('an old link with one pajama answer applies it to every size', () => {
  const p = new URLSearchParams('touched=1&size=2&size=3&pj=4-plus&dressy=rare&z2_sleep=pjs~most');
  const back = parseAnswers((k) => p.get(k), (k) => p.getAll(k));
  assert.equal(back.stages[2].pj, '4-plus');
  assert.equal(back.stages[3].pj, '4-plus');
  assert.equal(back.stages[2].sleep[0].freq, '7');
});

test('first visit uses defaults; a touched form with nothing chosen really means nothing', () => {
  const first = parseAnswers(() => null, () => []);
  assert.ok(first.stages[3].day.length > 0);
  const p = new URLSearchParams('touched=1&size=3');
  const touched = parseAnswers((k) => p.get(k), (k) => p.getAll(k));
  assert.equal(touched.stages[3].day.length, 0);
  assert.equal(touched.stages[3].gear.length, 0);
});

test('parseAnswers clamps numbers and ignores unknown choices and extra combinations', () => {
  const p = new URLSearchParams('touched=1&laundry=99&changes=bogus&spare=bogus&size=3&size=99');
  for (let i = 0; i < 10; i++) p.append('z3_day', 'sbs~7');
  for (let i = 0; i < 20; i++) p.append('z3_gear', i % 2 ? 'coat' : CUSTOM.replace('4000', `40${String(i).padStart(2, '0')}`));
  const back = parseAnswers((k) => p.get(k), (k) => p.getAll(k));
  assert.equal(back.laundry, 14);
  assert.equal(back.changes, 'one-two');
  assert.deepEqual(back.sizes, [3]);
  assert.equal(back.stages[3].day.length, 6);
  assert.ok(back.stages[3].gear.length <= 12);
});

test('defaults are independent copies, so editing one does not change the next', () => {
  const a = defaultAnswers(0);
  a.stages[3].day.push(combo('7', 'top'));
  a.stages[3].gear.push('coat');
  const b = defaultAnswers(0);
  assert.notEqual(a.stages[3].day.length, b.stages[3].day.length);
  assert.equal(b.stages[3].gear.length, 0);
});

test('typical routines use built-in names only', () => {
  for (const st of Object.values(defaultStages())) for (const x of [...st.sleep, ...st.day, ...st.dressy]) for (const k of x.cats) assert.ok(k in CATEGORY_NAMES, k);
});

test('a location\'s own month labels replace the fixed calendar', () => {
  // A mild place: nothing is ever cold, and December is only cool.
  const table = ['cool', 'cool', 'cool', 'mild', 'mild', 'warm', 'warm', 'warm', 'warm', 'mild', 'cool', 'cool'] as const;
  assert.equal(monthClass(11, false, false, table), 'cool');
  assert.equal(monthClass(11), 'cold'); // the fixed calendar says cold
  const a = base();
  a.months = table;
  const win = { ...sizeWindow(0, 6), monthIdx: [10, 11, 0], months: 'November to January', short: 'Nov-Jan' };
  a.stages[6].gear = ['snowsuit', 'coat'];
  const r = suggest(a, 6, 'winter', win);
  const q = (k: string) => r.rows.find((x) => x.key === k)!.qty;
  assert.equal(q('snowsuit'), 1); // no cold months here, so just the one that was chosen
  assert.equal(q('coat'), 2); // three cool months
  assert.equal(r.temp, 'cool');
  assert.ok(!suggestGear([10, 11, 0], 6, false, false, table).includes('snowsuit'));
});

test('the 39 built-in item types each sit in exactly one chip group and have an icon', async () => {
  const { CHIP_GROUPS } = await import('./survey');
  const { ITEM_ICONS } = await import('../item-icons');
  const listed = CHIP_GROUPS.flatMap((g) => g.keys);
  assert.equal(CAT_KEYS.length, 39);
  assert.deepEqual([...listed].sort(), [...CAT_KEYS].sort());
  for (const k of CAT_KEYS) assert.ok(ITEM_ICONS[k]?.length > 0, `icon for ${k}`);
  assert.equal(CATEGORY_NAMES.top, 'Short-sleeve top');
});

test('cardigan and pullover are cool-weather layers: in season for cool and cold months, never auto-suggested', () => {
  const a = only(base(), 4, 'day', [combo('7', 'sbs')]);
  a.stages[4].gear = ['cardigan', 'pullover'];
  const winter = [11, 0, 1, 2];
  const warm = [5, 6, 7];
  const rows = (months: number[]) => suggest(located(a), 4, 'winter', { ...sizeWindow(0, 4), monthIdx: months }).rows;
  assert.equal(rows(winter).find((r) => r.key === 'cardigan')!.qty, 2);
  assert.equal(rows(warm).find((r) => r.key === 'pullover')!.qty, 1); // chosen, so at least 1
  assert.ok(!suggestGear(winter, 4, false, false, TABLE).includes('cardigan'));
  assert.ok(!suggestGear(winter, 4, false, false, TABLE).includes('pullover'));
});

test('overalls and long-sleeve dress work as pieces in a combination', () => {
  const a = only(base(), 4, 'dressy', [combo('3-4', 'ldress'), combo('1-2', 'lovr')]);
  assert.ok(qOf(a, 4, 'ldress') >= 1 && qOf(a, 4, 'lovr') >= 1);
  assert.equal(qOf(only(base(), 4, 'day', [combo('7', 'sovr')]), 4, 'sovr') > 0, true);
});

test('answers saved as a query string read back the same, and typical answers stay far under the storage limit', () => {
  const a = defaultAnswers(4);
  a.laundry = 6;
  a.stages[3].gear = ['coat', 'hat', CUSTOM];
  const saved = answersToParams(a).toString();
  assert.ok(saved.length < 2500, `typical answers are ${saved.length} characters`);
  const p = new URLSearchParams(saved);
  const b = parseAnswers((k) => p.get(k), (k) => p.getAll(k), 0);
  assert.equal(b.laundry, 6);
  assert.equal(b.birthMonth, 4);
  assert.deepEqual(b.sizes, a.sizes);
  assert.deepEqual(b.stages[3].gear, ['coat', 'hat', CUSTOM]);
  assert.deepEqual(b.stages[5].day, a.stages[5].day);
  // junk in a stored value is dropped, never trusted
  const q = new URLSearchParams(`${saved}&z3_gear=notakey&z3_day=zzz~7&laundry=999`);
  const c = parseAnswers((k) => q.get(k), (k) => q.getAll(k), 0);
  assert.equal(c.laundry, 6);
  assert.ok(!c.stages[3].gear.includes('notakey'));
});

test('a newborn due in January gets winter suggestions, though Newborn lasts about a month', () => {
  const w = sizeWindow(0, 0);
  const s = suggestGear(w.monthIdx, 0, false, false, TABLE);
  assert.ok(w.monthIdx.length <= 2);
  assert.ok(s.includes('bunting') && s.includes('hat'), `got ${s.join(', ')}`);
});

test("rounds per question: a round's changed answers carry to its sizes; typical ones stay typical per size", () => {
  const a = defaultAnswers(0, [1, 2, 4]);
  // Sizes start together only where their typical answers match: 0-3M sleepers and swaddles apart from the rest at night,
  // 0-3M, 3-6M and 9-12M each with their own daytime outfits, one dressy round.
  assert.deepEqual(a.groups, { sleep: [[1], [2, 4]], day: [[1], [2], [4]], dressy: [[1, 2, 4]] });
  assert.deepEqual(effectiveStages(a)[4].sleep, typicalFor(4).sleep);
  // Sleep in two rounds (1-2, then 4); day all together.
  a.groups = { sleep: [[1, 2], [4]], day: [[1, 2, 4]], dressy: [[1, 2, 4]] };
  a.stages[1].sleep = [{ cats: ['footy'], freq: '7' }];
  a.stages[4].sleep = [{ cats: ['pjs'], freq: '7' }];
  a.stages[1].day = [{ cats: ['sbs'], freq: '7' }];
  const e = effectiveStages(a);
  assert.deepEqual(e[2].sleep, [{ cats: ['footy'], freq: '7' }]);
  assert.deepEqual(e[4].sleep, [{ cats: ['pjs'], freq: '7' }]);
  assert.deepEqual(e[4].day, [{ cats: ['sbs'], freq: '7' }], 'day was answered for all three');
  // Round trip; an old survey keeps every size its own.
  const p = answersToParams(a);
  assert.deepEqual(parseAnswers((k) => p.get(k), (k) => p.getAll(k)).groups, a.groups);
  for (const o of ['sleep', 'day', 'dressy']) p.delete(`grp_${o}`);
  assert.equal(parseAnswers((k) => p.get(k), (k) => p.getAll(k)).groups, undefined);
  p.append('grp', '1.2');
  p.append('grp', '4');
  assert.deepEqual(parseAnswers((k) => p.get(k), (k) => p.getAll(k)).groups?.day, [[1, 2], [4]], 'one list for all questions, from before');
});

test('rounds are tidied against the sizes planned', () => {
  assert.deepEqual(normalizeGroups([[4, 2], [6]], [2, 3, 4]), [[2, 3, 4]]);
  assert.deepEqual(normalizeGroups([[3], [2]], [2, 3]), [[2], [3]]);
  assert.deepEqual(normalizeGroups([], [5, 1]), [[1, 5]]);
});

test('toddler sizes have windows in years, up to 5T', () => {
  assert.equal(sizeWindow(0, 8).age, 'Age 2½ to 3 years');
  assert.equal(sizeWindow(0, 10).age, 'Age 4 to 5 years');
  assert.equal(sizeWindow(0, 10).months, 'All year');
});

test('cold swaps: each weather version gets a full rotation when worn 2 months or more (less, part of one), shared pieces count once', () => {
  // Born in May: 3-6M is Aug to Oct (warm, mild, cool on the built-in calendar). 9-12M (size 4) is Feb to Apr: cold, cool, cool.
  const a = only(located(base()), 2, 'day', [{ ...combo('7', 'sbs', 'pants'), cold: ['lsb', 'pants'] }]);
  a.birthMonth = 4;
  const plain = only(located(base()), 2, 'day', [combo('7', 'sbs', 'pants')]);
  plain.birthMonth = 4;
  const n = qOf(plain, 2, 'sbs');
  assert.equal(qOf(a, 2, 'pants'), n); // worn in both, so one rotation
  assert.equal(qOf(a, 2, 'sbs'), Math.ceil(n * 0.75)); // 1½ warm months: three quarters of a rotation
  assert.equal(qOf(a, 2, 'lsb'), Math.ceil(n * 0.75)); // 1½ cool months
  const b = only(located(base()), 4, 'day', [{ ...combo('7', 'sbs', 'pants'), cold: ['lsb', 'pants', 'socks'] }]);
  b.birthMonth = 4;
  assert.equal(qOf(b, 4, 'sbs'), 0); // no warm months
  assert.equal(qOf(b, 4, 'lsb'), qOf(b, 4, 'pants'));
  assert.equal(qOf(b, 4, 'socks'), qOf(b, 4, 'pants')); // added in cold weather
});

test('each outfit keeps its own cold version through the address; older per-question swaps become cold versions', () => {
  const a = defaultAnswers(0, [2]);
  a.stages[2].day = [{ cats: ['sbs', 'shorts'], freq: '7', cold: ['lsb', 'pants', 'hat'] }, { cats: ['romper'], freq: '1-2', cold: [] }, { cats: ['top'], freq: '1-2' }];
  const p = answersToParams(a);
  const back = parseAnswers((k) => p.get(k), (k) => p.getAll(k));
  assert.deepEqual(back.stages[2].day, a.stages[2].day);
  // Usual version when not edited: long sleeves and socks.
  assert.deepEqual(coldOf(back.stages[2].day[2], 'day'), ['lst', 'socks']);
  // A survey saved with swaps for the whole question.
  const old = new URLSearchParams(p);
  old.delete('z2_day');
  old.append('z2_day', 'sbs.pants~7');
  old.append('z2_day_cold', 'sbs~lsb');
  old.append('z2_day_cold', '+~socks');
  assert.deepEqual(parseAnswers((k) => old.get(k), (k) => old.getAll(k)).stages[2].day, [{ cats: ['sbs', 'pants'], freq: '7', cold: ['lsb', 'pants', 'socks'] }]);
});

test('weekCover flags days that do not make a week', () => {
  assert.equal(weekCover([combo('1-2', 'sbs'), combo('3-4', 'top')]).fits, false); // 4 to 6 days
  assert.deepEqual([weekCover([combo('1-2', 'sbs'), combo('3-4', 'top')]).lo, weekCover([combo('1-2', 'sbs'), combo('3-4', 'top')]).hi], [4, 6]);
  assert.equal(weekCover([combo('3-4', 'sbs'), combo('3-4', 'top')]).fits, true);
  assert.equal(weekCover([combo('7', 'sbs'), combo('1-2', 'top')]).fits, false); // 8 to 9
  assert.equal(weekCover([combo('7', 'sbs'), combo('lt1', 'top')]).fits, true);
});

test('typical day answers make a week for every size', () => {
  for (const s of [0, 2, 4, 7]) assert.equal(weekCover(typicalFor(s).day).fits, true);
});

test('copying a sibling keeps their routine on this child sizes, filling unanswered sizes from the nearest one', () => {
  const sib = defaultAnswers(3, [2, 3]);
  sib.laundry = 9;
  sib.changes = 'three-plus';
  sib.stages[3].day = [combo('7', 'romper')];
  sib.stages[3].gear = ['coat'];
  sib.groups = { sleep: [[2], [3]], day: [[3], [2]], dressy: [[2, 3]] };
  const mine = defaultAnswers(8, [6, 7]);
  const out = copyAnswers(sib, mine);
  assert.equal(out.laundry, 9);
  assert.equal(out.changes, 'three-plus');
  assert.equal(out.birthMonth, 8);
  assert.deepEqual(out.sizes, [6, 7]);
  assert.deepEqual(out.stages[3].day, [combo('7', 'romper')]); // answered
  assert.deepEqual(out.stages[2].day, typicalFor(2).day); // its own round, left typical
  assert.deepEqual(out.stages[6].day, typicalFor(6).day); // toddler band: none answered
  assert.deepEqual(out.stages[1].day, typicalFor(1).day);
  const near = copyAnswers({ ...sib, sizes: [3] }, defaultAnswers(0, [2]));
  assert.deepEqual(near.stages[2].day, typicalFor(2).day); // never answered: typical, not borrowed
});

test('copied answers keep each size its own outfits through the rounds', () => {
  const sib = defaultAnswers(3, [7, 8]);
  sib.groups = undefined;
  sib.stages[7].day = [combo('7', 'romper')];
  sib.stages[8].day = [combo('7', 'top', 'pants')];
  const out = copyAnswers(sib, defaultAnswers(0, [7, 8]));
  const eff = effectiveStages(out);
  assert.deepEqual(eff[7].day, [combo('7', 'romper')]);
  assert.deepEqual(eff[8].day, [combo('7', 'top', 'pants')]);
  assert.deepEqual(out.groups?.day, [[7], [8]]);
  assert.deepEqual(out.groups?.sleep, [[7, 8]]);
});

test('typical routines: warm-weather outfits, with cold swaps to long sleeves, pants and socks', () => {
  for (const s of SURVEY_SIZES) {
    const t = typicalFor(s);
    assert.equal(weekCover(t.day).fits, true, `week for ${s}`);
    const k = t.day.flatMap((x) => x.cats);
    assert.ok(!k.includes('socks') && !k.includes('lsb') && !k.includes('lst'), `warm pieces for ${s}`);
    const cold = t.day.flatMap((x) => coldOf(x, 'day'));
    assert.ok(cold.includes('socks') && !cold.includes('shorts') && !cold.includes('sbs') && !cold.includes('top'), `cold swaps for ${s}`);
  }
  assert.ok(typicalFor(0).day.find((x) => x.cats.includes('footy'))!.freq === '5-6'); // newborns: mostly sleepers
  assert.ok(!typicalFor(0).day.flatMap((x) => x.cats).includes('shorts')); // newborn legs stay covered
  for (const s of [4, 5, 6]) assert.ok(typicalFor(s).sleep[0].cats.includes('footy'));
  assert.ok(!typicalFor(6).sleep[0].cats.includes('sack'));
  assert.deepEqual(typicalFor(7).sleep[0].cats, ['pjs']);
  for (const s of [2, 3]) assert.ok(typicalFor(s).day.every((x) => !x.cats.includes('top') && !x.cats.includes('lst'))); // bodysuits under 9M
  for (const s of [7, 10]) assert.ok(typicalFor(s).day.flatMap((x) => x.cats).includes('shorts'));
});

test('simplifyRows puts bodysuits, tops, pants or shorts and the dressy outfit on one line each', () => {
  const r = { size: 7, window: sizeWindow(0, 7), season: 'summer' as const, temp: null, notes: [], rows: [
    { key: 'top', name: 'Short-sleeve top', qty: 4, why: '' }, { key: 'lst', name: 'Long-sleeve top', qty: 3, why: '' },
    { key: 'pants', name: 'Pants', qty: 4, why: '' }, { key: 'shorts', name: 'Shorts', qty: 4, why: '' }, { key: 'socks', name: 'Socks', qty: 8, why: 'x' },
  ] };
  const s = simplifyRows(r);
  assert.deepEqual(s.rows.map((x) => [x.name, x.qty, x.why]), [['Top', 7, 'Short or long sleeves, whatever suits your weather.'], ['Pants or shorts', 8, 'Whatever suits your weather.'], ['Socks', 8, '']]);
  assert.equal(r.rows[0].qty, 4); // the original is left alone
});

test('simplifyRows: a dressy outfit, and sleep notes only when sleepers are worn in the day too', () => {
  const r = { size: 0, window: sizeWindow(0, 0), season: 'summer' as const, temp: null, notes: [], rows: [
    { key: 'footy', name: 'Footy sleeper', qty: 10, why: '7 for 8 daytime outfits (Footy sleeper, 5 to 6 days). 3 for sleep (Footy sleeper + Swaddle, every day): 2 to wear between loads, plus 1 in the wash.' },
    { key: 'swaddle', name: 'Swaddle', qty: 3, why: '3 for sleep (Footy sleeper + Swaddle, every day): 2 to wear between loads, plus 1 in the wash.' },
    { key: 'romper', name: 'Romper', qty: 1, why: '1 for dressy outfits (Romper, 1 to 2 days).' },
  ] };
  assert.deepEqual(simplifyRows(r).rows.map((x) => [x.name, x.why]), [
    ['Footy sleeper', '7 for daytime, 3 for sleep.'], ['Swaddle', ''], ['Dressy outfit', 'Whatever dressy means for your family.'],
  ]);
});

test('pluralName: plural when the count is not 1', () => {
  const cases: [string, number, string][] = [
    ['Footy sleeper', 4, 'Footy sleepers'], ['Footy sleeper', 1, 'Footy sleeper'], ['Pants', 8, 'Pants'], ['Socks', 2, 'Socks'],
    ['Pants or shorts', 8, 'Pants or shorts'], ['Dress', 2, 'Dresses'], ['Long-sleeve dress', 3, 'Long-sleeve dresses'],
    ['Pullover / hoodie', 2, 'Pullovers / hoodies'], ['Warm hat / beanie', 2, 'Warm hats / beanies'], ['Pajama set', 3, 'Pajama sets'],
    ['Bodysuit', 0, 'Bodysuits'], ['Onesie', 2, 'Onesies'], ['Baby', 2, 'Babies'],
  ];
  for (const [n, c, want] of cases) assert.equal(pluralName(n, c), want, `${n} x${c}`);
});

test('moveAnswers carries a routine onto new sizes in order', () => {
  const a = defaultAnswers(0, [4, 5]);
  a.laundry = 5;
  a.stages[4].day = [combo('7', 'top', 'pants')];
  a.stages[5].day = [combo('7', 'dress')];
  a.stages[5].gear = ['coat'];
  a.groups = { sleep: [[4, 5]], day: [[4], [5]], dressy: [[4, 5]] };
  const m = moveAnswers(a, [3, 4]);
  assert.deepEqual(m.sizes, [3, 4]);
  assert.equal(m.laundry, 5);
  assert.deepEqual(m.stages[3].day, [combo('7', 'top', 'pants')]);
  assert.deepEqual(m.stages[4].day, [combo('7', 'dress')]);
  assert.deepEqual(m.stages[4].gear, ['coat']);
  assert.deepEqual(m.groups?.day, [[3], [4]]);
  assert.deepEqual(m.groups?.sleep, [[3, 4]]);
  assert.equal(moveAnswers(a, [4, 5]).stages[4], a.stages[4]); // same sizes: unchanged
});

test('shortNotes keeps outerwear notes and day-and-night sleeper counts only', () => {
  const r = { size: 3, window: sizeWindow(0, 3), season: 'summer' as const, temp: null, notes: [], rows: [
    { key: 'sbs', name: 'Short-sleeve bodysuit', qty: 4, why: '4 for 7 daytime outfits (...).' },
    { key: 'footy', name: 'Footy sleeper', qty: 6, why: '6 for sleep (Footy sleeper + Sleep sack, every day): 5 to wear between loads, plus 1 in the wash.' },
    { key: 'jacket', name: 'Light jacket', qty: 1, why: 'Add more to suit your weather.' },
  ] };
  assert.deepEqual(shortNotes(r).rows.map((x) => x.why), ['', '', 'Add more to suit your weather.']);
});

test('free plan: no weather swaps, every outfit is the same in every month', () => {
  const a = withoutSwaps(defaultAnswers(0, [2]));
  for (const occ of ['sleep', 'day', 'dressy'] as const) for (const x of a.stages[2][occ]) assert.deepEqual(coldOf(x, occ), x.cats);
  const typical = defaultAnswers(0, [2]).stages[2].day[0];
  assert.notDeepEqual(coldOf(typical, 'day'), typical.cats); // Premium still swaps
});

test('without swaps, typical outfits follow the weather', () => {
  const day = typicalFor(2).day;
  const warm = stageForWeather(typicalFor(2), true, false).day;
  const cold = stageForWeather(typicalFor(2), false, true).day;
  const both = stageForWeather(typicalFor(2), true, true).day;
  assert.deepEqual(warm.map((x) => x.cats), day.map((x) => x.cats));
  assert.deepEqual(cold.map((x) => x.cats), day.map((x) => coldOf(x, 'day')));
  assert.ok(both.length > day.length);
  for (const x of [...warm, ...cold, ...both]) assert.deepEqual(x.cold, x.cats);
  assert.deepEqual(weatherKinds([0, 1]), { warm: false, cold: true });
  assert.deepEqual(weatherKinds([6, 7]), { warm: true, cold: false });
});

test('without swaps, sizes in different weather start in separate rounds', () => {
  assert.deepEqual(typicalGroups([2, 3]).day, [[2, 3]]);
  assert.deepEqual(typicalGroups([2, 3], (s) => (s === 2 ? 'c' : 'wc')).day, [[2], [3]]);
  assert.deepEqual(typicalGroups([2, 3], () => 'c').day, [[2, 3]]);
});

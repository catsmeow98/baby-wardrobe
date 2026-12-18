import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forecast } from './forecast';
import { forecastWindows, sizeSpans, windowFromDates, monYY, monthSpan } from './windows';
import { SURVEY_SIZES, sizeWindow } from './survey';

test('windowFromDates: months run from the start month to the month before the next size starts', () => {
  const w = windowFromDates('2027-04-10', '2027-07-01');
  assert.equal(w.short, 'Apr–Jun ’27');
  assert.equal(w.months, 'April to June ’27');
  assert.equal(w.season, 'spring');
  assert.equal(w.source, 'forecast');
});
test('windowFromDates: a window that ends on the 1st excludes that month; one that ends later includes it', () => {
  assert.equal(windowFromDates('2027-04-10', '2027-07-02').short, 'Apr–Jul ’27');
  assert.equal(windowFromDates('2027-04-10', '2027-05-01').short, 'Apr ’27');
});
test('windowFromDates: a year or more is all year, and the year can wrap', () => {
  assert.equal(windowFromDates('2027-04-10', '2028-06-01').short, 'All year');
  assert.equal(windowFromDates('2027-11-05', '2028-02-20').short, 'Nov ’27 – Feb ’28');
});
test('windowFromDates: season follows the middle of the window', () => {
  assert.equal(windowFromDates('2027-11-05', '2028-02-20').season, 'winter');
  assert.equal(windowFromDates('2027-06-05', '2027-09-01').season, 'summer');
});
test('windowFromDates: the current size says "Now"', () => {
  assert.match(windowFromDates('2027-04-10', '2027-07-01', true).age, /^Now to /);
});
test('forecastWindows: no forecast means no windows; sizes before the current size are left to the age guide', () => {
  assert.deepEqual(forecastWindows(null, '2027-01-01', 2), {});
  const f = forecast('girls', '2026-10-01', [{ date: '2026-11-01', lengthIn: 22 }], '2026-11-25', 36);
  assert.ok(f);
  const w = forecastWindows(f, '2026-11-25', 1);
  assert.equal(w[0], undefined);
  assert.ok(w[1]);
  assert.match(w[1].age, /^Now to /);
});

test('sizeSpans with chain: a picked size runs from today and the next size follows straight on', () => {
  const [a, b, c] = SURVEY_SIZES.slice(3, 6);
  const typical = (s: number) => sizeWindow(0, s).endAge - sizeWindow(0, s).startAge;
  // Born long ago, so the picked size is behind age: it still runs its full typical length from today.
  const late = sizeSpans({ forecast: null, today: '2026-12-08', current: a, born: '2024-01-01', orders: SURVEY_SIZES, chain: true });
  assert.equal(late[a].start, '2026-12-08');
  assert.equal(late[b].start, late[a].end);
  assert.equal(late[c].start, late[b].end);
  const months = (x: string, y: string) => (Number(y.slice(0, 4)) - Number(x.slice(0, 4))) * 12 + Number(y.slice(5, 7)) - Number(x.slice(5, 7));
  assert.equal(months(late[b].start, late[b].end), typical(b));
  assert.equal(months(late[a].start, late[a].end), typical(a));
  // Without chain the next size would go by age alone, in the past here; it is never skipped: it starts when the picked
  // size ends, marked overdue (any time now).
  const plain = sizeSpans({ forecast: null, today: '2026-12-08', current: a, born: '2024-01-01', orders: SURVEY_SIZES });
  assert.equal(plain[b].start, plain[a].end);
  assert.equal(plain[b].overdue, true);
  assert.ok(plain[c].start >= plain[b].end);
});

test('month labels carry a two-digit year', () => {
  assert.equal(monYY('2027-05-14'), 'May ’27');
  assert.equal(monthSpan('2028-01-01', '2028-05-31'), 'Jan–May ’28');
  assert.equal(monthSpan('2027-05-01', '2028-01-31'), 'May ’27 – Jan ’28');
  assert.equal(monthSpan('2027-05-01', '2027-05-20'), 'May ’27');
  assert.equal(monthSpan('2027-05-01', '2028-01-31', true), 'May ’27 to January ’28');
});

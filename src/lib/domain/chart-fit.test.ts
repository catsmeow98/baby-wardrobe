import { test } from 'node:test';
import assert from 'node:assert/strict';
import { driftedSize, fitOffsetFor } from './chart-fit';
import { dateAtSize, forecast, nextFrom, sizeFor, transition } from './forecast';
import { sizeSpans } from './windows';

// Chart: 6M is 24-27 in (order 2), 9M 27-28.5 (3), 12M 28.5-30 (4).
test('chart offset: none when the chart agrees with the size set', () => {
  assert.equal(fitOffsetFor(25, 2), 0);
  assert.equal(fitOffsetFor(28, 2, 3), 0); // a range that includes the chart's size
});

test('chart offset: the child sits mid-size in the size set', () => {
  // 28 in is 9M on the chart; set to 6M (24-27, middle 25.5): runs 2.5 in small for the chart.
  const off = fitOffsetFor(28, 2);
  assert.equal(off, 2.5);
  assert.equal(sizeFor(28, off), 2);
  // 25 in is 6M on the chart; set to 9M (27-28.5, middle 27.75): sized up, -2.75.
  const up = fitOffsetFor(25, 3);
  assert.equal(up, -2.7);
  assert.equal(sizeFor(25, up), 3);
});

test('drift: only once a measurement passes the top of the size set', () => {
  assert.equal(driftedSize(28, 2.5, 2), null); // still 6M for this child
  assert.equal(driftedSize(29.6, 2.5, 2), 3); // now 9M for this child
  assert.equal(driftedSize(29.6, 2.5, 3), null); // a 6M-9M range already covers it
});

test('forecast follows the size set: next size is the one after it', () => {
  // A girl measuring 28 in at 6 months is 9M on the chart; she wears 6M.
  const f = forecast('girls', '2026-06-16', [{ date: '2026-12-16', lengthIn: 28 }], '2026-12-16', 24)!;
  assert.equal(transition(f).now, 3);
  f.fitOffset = fitOffsetFor(28, 2);
  const t = transition(f);
  assert.equal(t.now, 2);
  assert.equal(t.next?.size, 3);
  // The 9M date moves later with the offset.
  const chart = { ...f, fitOffset: 0 };
  assert.ok(dateAtSize(f, 0, 3)! > dateAtSize(chart, 0, 3)!);
});

test('no size is skipped when the chart runs ahead of the size set', () => {
  // Chart says 12M (two sizes past 6M); without the offset the 9M dates are in the past.
  const f = forecast('girls', '2026-03-16', [{ date: '2026-12-16', lengthIn: 29.5 }], '2026-12-16', 24)!;
  const spans = sizeSpans({ forecast: f, today: '2026-12-16', current: 2, born: '2026-03-16', orders: [0, 1, 2, 3, 4, 5, 6] });
  assert.equal(spans[2].start, '2026-12-16');
  assert.equal(spans[3].start, spans[2].end);
  assert.ok(spans[3].start >= '2026-12-16');
  assert.equal(spans[3].overdue, true);
  assert.ok(spans[4].start >= spans[3].end);
});

test('the forecast starts from the latest measurement', () => {
  // Tessa: 32 in on Nov 30, 34.5 in today. The projection today is today's measurement, not an average.
  const f = forecast('girls', '2025-05-01', [{ date: '2026-11-30', lengthIn: 32 }, { date: '2026-12-17', lengthIn: 34.5 }], '2026-12-17', 12)!;
  assert.ok(Math.abs(f.rows[0].mid - 34.5) < 0.05);
});

test('next size: always the one after the size set, any time now when already due', () => {
  // Set to 12-18M (5) at 34.5 in, offset 3.5: 18-24M (6) comes later.
  const f = forecast('girls', '2025-05-01', [{ date: '2026-12-17', lengthIn: 34.5 }], '2026-12-17', 12)!;
  f.fitOffset = fitOffsetFor(34.5, 5);
  const n = nextFrom(f, 5)!;
  assert.equal(n.size, 6);
  assert.equal(n.soon, false);
  // With the plain chart she's already past 12-18M: the next is 18-24M (not skipped), due now.
  const plain = { ...f, fitOffset: 0 };
  assert.deepEqual(nextFrom(plain, 5), { size: 6, date: '2026-12-17', soon: true });
});

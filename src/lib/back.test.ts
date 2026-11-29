import test from 'node:test';
import assert from 'node:assert/strict';
import { safeBackAny, currentUrl, safeBack, withParams } from './back';

test('currentUrl keeps filters and drops one-time messages', () => {
  assert.equal(currentUrl('/closet', { group: 'g1', q: 'bib', error: 'x', added: '3' }), '/closet?group=g1&q=bib');
  assert.equal(currentUrl('/closet', {}), '/closet');
  assert.equal(currentUrl('/closet', { color: undefined }), '/closet');
});
test('safeBack accepts only addresses under the base path', () => {
  assert.equal(safeBack('/closet?cat=a&sort=name', '/closet'), '/closet?cat=a&sort=name');
  assert.equal(safeBack('/closet', '/closet'), '/closet');
  assert.equal(safeBack('/closetx?a=1', '/closet'), '/closet');
  assert.equal(safeBack('//evil.com', '/closet'), '/closet');
  assert.equal(safeBack('https://evil.com', '/closet'), '/closet');
  assert.equal(safeBack('/settings?x=1', '/closet'), '/closet');
  assert.equal(safeBack('/closet?a=1\nSet-Cookie:x', '/closet'), '/closet');
  assert.equal(safeBack(null, '/closet'), '/closet');
  assert.equal(safeBack(undefined, '/shopping'), '/shopping');
});
test('safeBack drops one-time messages that were saved in the address', () => {
  assert.equal(safeBack('/closet?cat=a&error=bad&back=%2Fx', '/closet'), '/closet?cat=a');
});
test('withParams sets and replaces values', () => {
  assert.equal(withParams('/goals?size=2&group=g', { size: '4', saved: '1' }), '/goals?size=4&group=g&saved=1');
  assert.equal(withParams('/shopping', { ok: 'Done.' }), '/shopping?ok=Done.');
  assert.equal(withParams('/shopping?ok=a', { ok: undefined }), '/shopping');
});

test('safeBackAny accepts an address under any listed section and nothing else', () => {
  const B = ['/goals', '/welcome'];
  assert.equal(safeBackAny('/welcome?step=goals', B, '/goals'), '/welcome?step=goals');
  assert.equal(safeBackAny('/welcome?step=goals&saved=1&size=3', B, '/goals'), '/welcome?step=goals&size=3');
  assert.equal(safeBackAny('/goals?size=2', B, '/goals'), '/goals?size=2');
  assert.equal(safeBackAny('/welcome?x=\\y', B, '/goals'), '/welcome'); // malformed, but still inside the section: the section's own page
  for (const bad of ['/welcomeevil', '//evil.example', 'https://evil.example', '/closet', undefined, 5]) assert.equal(safeBackAny(bad, B, '/goals'), '/goals', String(bad));
});

test('safeBack keeps every value of a repeated filter', () => {
  const back = '/closet?cat=a&cat=b&size=3&ok=Saved';
  assert.equal(safeBack(back, '/closet'), '/closet?cat=a&cat=b&size=3');
  assert.equal(withParams(safeBack(back, '/closet'), { added: '2' }), '/closet?cat=a&cat=b&size=3&added=2');
  const many = `/closet?${Array.from({ length: 30 }, (_, i) => `cat=${'0'.repeat(28)}${String(i).padStart(8, '0')}`).join('&')}`;
  assert.equal(safeBack(many, '/closet'), many, 'many item types still fit');
});

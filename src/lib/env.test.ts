import { test } from 'node:test';
import assert from 'node:assert/strict';
import { env } from './env';

test('site address has no trailing slash, so links never get a double slash', () => {
  const before = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NEXT_PUBLIC_SITE_URL = 'https://example.app/';
  assert.equal(`${env.siteUrl()}/auth/callback`, 'https://example.app/auth/callback');
  process.env.NEXT_PUBLIC_SITE_URL = 'https://example.app';
  assert.equal(env.siteUrl(), 'https://example.app');
  if (before === undefined) delete process.env.NEXT_PUBLIC_SITE_URL; else process.env.NEXT_PUBLIC_SITE_URL = before;
});

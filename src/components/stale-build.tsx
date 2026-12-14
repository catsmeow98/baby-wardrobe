'use client';

import { useEffect } from 'react';

/** Errors that mean this page was loaded from an older release than the server now runs (after a deploy). */
export const isStaleBuild = (m: unknown) =>
  /failed-to-find-server-action|Server Action .* was not found|ChunkLoadError|Loading chunk .* failed|Failed to fetch dynamically imported module/i.test(String(m ?? ''));

/** Reloads once (per minute) so the page picks up the new release; a second failure is left to show. */
export function reloadForNewBuild() {
  try {
    const last = Number(sessionStorage.getItem('stale-reload') ?? 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem('stale-reload', String(Date.now()));
  } catch { /* no storage: reload anyway */ }
  window.location.reload();
  return true;
}

/**
 * A page left open across a release (common in the phone app) still holds the old buttons: a Save then calls an action
 * the new server doesn't know, and nothing seems to happen. When that happens, reload to the new release.
 */
export function StaleBuild() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => { if (isStaleBuild(e.message) || isStaleBuild(e.error?.message)) reloadForNewBuild(); };
    const onReject = (e: PromiseRejectionEvent) => { if (isStaleBuild((e.reason as Error | undefined)?.message ?? e.reason)) reloadForNewBuild(); };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onReject);
    return () => { window.removeEventListener('error', onError); window.removeEventListener('unhandledrejection', onReject); };
  }, []);
  return null;
}

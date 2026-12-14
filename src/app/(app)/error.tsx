'use client';

import { useEffect } from 'react';
import { isStaleBuild, reloadForNewBuild } from '@/components/stale-build';

/** Something broke on a page: after a release, reload to it; otherwise say so and offer to try again. */
export default function AppError({ error, reset }: { error: Error; reset: () => void }) {
  const stale = isStaleBuild(error?.message);
  useEffect(() => { if (stale) reloadForNewBuild(); }, [stale]);
  return (
    <div className="flex flex-col items-start gap-3 py-10">
      <h1 className="font-display text-2xl font-bold">{stale ? 'Updating…' : 'Something went wrong'}</h1>
      <p className="text-sm text-muted">{stale ? 'A new version of the app is out. Loading it now.' : 'That didn’t work. Try again, and if it keeps happening, reload the page.'}</p>
      {!stale && (
        <div className="flex gap-2">
          <button type="button" onClick={() => reset()} className="rounded-full bg-accent px-4 py-2 text-sm font-bold text-accent-ink">Try again</button>
          <button type="button" onClick={() => window.location.reload()} className="rounded-full border border-line px-4 py-2 text-sm">Reload</button>
        </div>
      )}
    </div>
  );
}

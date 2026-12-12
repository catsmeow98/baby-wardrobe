'use client';

import { useState } from 'react';

/**
 * Which clothes count for a child, as three pills: Neutral (always on), Boys and Girls, at least one of the last two. That
 * covers the three choices stored: girl's and neutral, boy's and neutral, or anything.
 */
export function WearsPills({ name, defaultValue = 'any' }: { name: string; defaultValue?: string }) {
  const [girls, setGirls] = useState(defaultValue !== 'boy');
  const [boys, setBoys] = useState(defaultValue !== 'girl');
  const value = girls && boys ? 'any' : girls ? 'girl' : 'boy';
  const pill = (on: boolean) => `flex h-9 items-center rounded-full border px-3.5 text-sm ${on ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface'}`;
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">Wears</legend>
      <input type="hidden" name={name} value={value} />
      <div className="flex flex-wrap gap-2">
        <span className={`${pill(true)} opacity-80`} aria-label="Neutral, always on">Neutral</span>
        <button type="button" aria-pressed={boys} className={pill(boys)} onClick={() => { if (boys && !girls) return; setBoys(!boys); }}>Boys</button>
        <button type="button" aria-pressed={girls} className={pill(girls)} onClick={() => { if (girls && !boys) return; setGirls(!girls); }}>Girls</button>
      </div>
      <span className="text-xs text-muted">Which clothes count for them in the shared closet. Neutral always does.</span>
    </fieldset>
  );
}

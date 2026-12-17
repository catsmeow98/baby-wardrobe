'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { answerDrift } from '@/app/(app)/children/actions';
import { btnCls, btnGhostCls } from '@/components/ui';

/** "Ophelia measures like 9-12M. Has Ophelia moved up?" with Moved up / Still 6-9M (see answerDrift). */
export function DriftQuestion({ childId, name, measuresLike, setTo }: { childId: string; name: string; measuresLike: string; setTo: string; back?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<'up' | 'stay' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  async function go(answer: 'up' | 'stay') {
    setBusy(answer);
    setError(null);
    try {
      const res = await answerDrift(childId, answer);
      if (res.error) setError(res.error);
      else if (res.go) router.push(res.go);
      else startTransition(() => router.refresh());
    } catch {
      setError('Could not reach the server. Try again.');
    }
    setBusy(null);
  }
  return (
    <div className="flex flex-col gap-2 py-2">
      <p className="text-sm"><b>{name} measures like {measuresLike}.</b> Has {name} moved up from {setTo}? <span className="text-muted">Not every child matches the size chart; your answer keeps the forecast in step.</span></p>
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      <div className="flex gap-2">
        <button type="button" disabled={busy !== null} onClick={() => go('up')} className={`${btnCls} flex-1 justify-center`}>{busy === 'up' ? 'Saving…' : 'Moved up'}</button>
        <button type="button" disabled={busy !== null} onClick={() => go('stay')} className={`${btnGhostCls} flex-1 justify-center`}>{busy === 'stay' ? 'Saving…' : `Still ${setTo}`}</button>
      </div>
    </div>
  );
}

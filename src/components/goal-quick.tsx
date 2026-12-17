'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { answerGoalReminder } from '@/app/(app)/reminder-actions';

/** Looks good / Remind me later under a goal row on Home: saves, then Home redraws without that reminder. */
export function GoalQuick({ kid, size, has }: { kid: string; size: number; has: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  async function go() {
    setBusy(true);
    setError(null);
    try {
      const e = await answerGoalReminder([kid], size, has ? 'good' : 'later');
      if (e) setError(e);
      else { setDone(true); startTransition(() => router.refresh()); }
    } catch {
      setError('Could not reach the server. Try again.');
    }
    setBusy(false);
  }
  return (
    <div className="-mt-2 flex justify-end gap-2 pb-2 text-xs">
      {error && <span role="alert" className="text-bad">{error}</span>}
      {done ? <span role="status" className="text-muted">{has ? 'Marked as looked over' : 'We’ll remind you later'}</span>
        : <button type="button" className="text-muted underline" disabled={busy} onClick={go}>{busy ? 'Saving…' : has ? 'Looks good' : 'Remind me later'}</button>}
    </div>
  );
}

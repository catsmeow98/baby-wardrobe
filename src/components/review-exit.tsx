'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { saveSurveyDraft } from '@/app/(app)/survey/actions';

/** Save for later and Exit on the survey's review page, as on its other screens. Saving reopens on the last screen. */
export function ReviewExit({ params, back }: { params: string; back: string }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const save = async () => {
    setSaving(true);
    setError(undefined);
    try {
      const e = await saveSurveyDraft(params, 'end');
      if (e) setError(e); else router.push(back);
    } catch {
      setError('Could not reach the server. Try again.');
    }
    setSaving(false);
  };
  const leave = () => {
    if (window.confirm('Leave without saving these goals? To keep your answers, use Save for later instead.')) router.push(back);
  };
  return (
    <span className="flex flex-col items-end gap-1">
      <span className="flex items-center gap-4 text-sm">
        <button type="button" className="font-semibold text-accent underline" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save for later'}</button>
        <button type="button" className="underline" onClick={leave}>Exit</button>
      </span>
      {error && <span role="alert" className="text-xs text-bad">{error}</span>}
    </span>
  );
}

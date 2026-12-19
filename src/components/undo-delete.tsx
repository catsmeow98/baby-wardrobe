'use client';

import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { release, showToast } from '@/lib/toast';
import { commitDelete, type UndoKind } from '@/app/(app)/undo-actions';

/**
 * A delete with Undo instead of "Are you sure?": the thing disappears at once (anything marked data-del-id={id}), a
 * message offers Undo for a few seconds, and only then is it deleted. With `goTo` (deleting from its own page) it moves
 * to that list first.
 */
export function UndoDelete({ kind, id, text, goTo, className, children }: {
  kind: UndoKind; id: string; text: string; goTo?: string; className: string; children: ReactNode;
}) {
  const router = useRouter();
  const go = () => {
    if (goTo) router.push(goTo);
    showToast({
      text,
      hide: [id],
      undo: () => {},
      done: async () => {
        let error: string | undefined;
        try { error = (await commitDelete(kind, id)).error; } catch { error = 'Could not reach the server, so nothing was deleted.'; }
        if (error) { release(id); showToast({ text: error }); }
        router.refresh();
      },
    });
  };
  return <button type="button" onClick={go} className={className}>{children}</button>;
}

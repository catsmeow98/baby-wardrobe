'use client';

import { useState } from 'react';
import { Sheet } from './sheet';

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

/** "See all N" link that opens every measurement in a bottom panel, newest first, each with Delete. */
export function AllMeasurements({ items, childId, onDelete }: {
  items: { id: string; date: string; lengthIn: number }[];
  childId: string;
  onDelete: (formData: FormData) => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="text-sm font-bold text-accent underline" onClick={() => setOpen(true)}>See all {items.length}</button>
      {open && (
        <Sheet label="All measurements" onClose={() => setOpen(false)}>
          <h2 className="font-display text-lg font-bold">All measurements</h2>
          <ul className="mt-2">
            {[...items].reverse().map((m) => (
              <li key={m.id} className="flex min-h-12 items-center justify-between gap-3 border-t border-line first:border-t-0">
                <span>{day(m.date)} <b className="ml-1 tabular-nums">{m.lengthIn} in</b></span>
                <form action={onDelete}>
                  <input type="hidden" name="id" value={m.id} />
                  <input type="hidden" name="childId" value={childId} />
                  <button className="text-sm text-bad underline" type="submit">Delete</button>
                </form>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </>
  );
}

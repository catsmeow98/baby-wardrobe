'use client';

import { useRef, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Sheet } from './sheet';
import { editItem } from '@/app/(app)/closet/actions';

export const pencil = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M14 6l4 4" /></svg>
);

/**
 * One editable detail on the item page: tapping it (or its pencil) opens a panel with just that field. There is no Save
 * button anywhere: choices save as they are tapped (auto), and typed fields save when the panel closes (or on Enter). The
 * page refreshes behind it.
 */
export function EditField({ itemId, fields, title, auto = false, label, value, as = 'row', save: saveAction = editItem, children }: {
  itemId: string;
  /** What saves it: an item by default; an outfit passes its own. Returns an error, or nothing when saved. */
  save?: (formData: FormData) => Promise<string | undefined>;
  /** The form names this panel changes; everything else stays as saved. */
  fields: string;
  title: string;
  auto?: boolean;
  /** A detail row (label, value, pencil), or the page title (value, with a pencil beside it). */
  label?: string;
  value: ReactNode;
  as?: 'row' | 'title';
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const dirty = useRef(false);
  const router = useRouter();
  const save = (fd: FormData) => start(async () => {
    const e = await saveAction(fd);
    setError(e ?? null);
    if (!e) {
      dirty.current = false;
      router.refresh();
      if (!auto) setOpen(false);
    }
  });
  // Closing saves anything typed; a problem keeps the panel open to show it.
  const close = () => {
    if (!auto && dirty.current && form.current) form.current.requestSubmit();
    else setOpen(false);
  };
  return (
    <>
      {as === 'title' ? (
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">{value}</div>
          <button type="button" onClick={() => { setError(null); dirty.current = false; setOpen(true); }} className="flex size-10 shrink-0 items-center justify-center rounded-full text-accent" aria-label={`Edit ${title.toLowerCase()}`}>{pencil}</button>
        </div>
      ) : <DetailRow label={label ?? title} value={value} onOpen={() => { setError(null); dirty.current = false; setOpen(true); }} />}
      {open && (
        <Sheet label={title} onClose={close}>
          <form ref={form} action={save} className="flex flex-col gap-3" onChange={() => { dirty.current = true; }} onInput={() => { dirty.current = true; }}
            // Choices (pills, swatches) save as soon as one is tapped.
            onClick={(e) => {
              // Buttons that change a hidden field (a tag's ×, a suggested tag) fire no change event: count them as edits.
              if (e.target instanceof Element && e.target.closest('button')) dirty.current = true;
              if (auto && e.target instanceof Element && e.target.closest('[role="radio"]')) setTimeout(() => form.current?.requestSubmit(), 0);
            }}>
            <h2 className="text-lg font-extrabold">{title}</h2>
            <input type="hidden" name="id" value={itemId} />
            <input type="hidden" name="fields" value={fields} />
            {children}
            {error && <p role="alert" className="text-sm text-bad">{error}</p>}
            <p className="text-xs text-muted" aria-live="polite">{pending ? 'Saving…' : 'Changes save automatically. Pull down to close.'}</p>
          </form>
        </Sheet>
      )}
    </>
  );
}

/** A detail row: label, value, pencil; the whole row opens its editor. */
export function DetailRow({ label, value, onOpen }: { label: string; value: ReactNode; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="flex min-h-12 w-full items-center gap-3 border-t border-line py-2 text-left text-sm first:border-t-0">
      <span className="w-24 shrink-0 text-muted">{label}</span>
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{value}</span>
      <span className="shrink-0 text-accent">{pencil}<span className="sr-only">Edit {label}</span></span>
    </button>
  );
}

/** The item's photos, one at a time, swiped sideways. With none, the placeholder (the item type's icon) fills the space. */
export function PhotoStrip({ photos, alt, action, placeholder }: { photos: string[]; alt: string; action: ReactNode; placeholder?: ReactNode }) {
  const [at, setAt] = useState(0);
  return (
    <div className="relative overflow-hidden rounded-2xl bg-line/60">
      {photos.length ? (
        <div className="flex aspect-[4/3] snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
          onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photos.map((u, i) => <img key={i} src={u} alt={`${alt}, photo ${i + 1}`} className="h-full w-full shrink-0 snap-center object-contain" />)}
        </div>
      ) : <div className="flex aspect-[4/3] items-center justify-center text-muted">{placeholder}</div>}
      {photos.length > 1 && (
        <span className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5" aria-hidden="true">
          {photos.map((_, i) => <i key={i} className={`size-1.5 rounded-full ${i === at ? 'bg-ink' : 'bg-muted/50'}`} />)}
        </span>
      )}
      <span className="absolute bottom-2.5 right-2.5">{action}</span>
    </div>
  );
}

/** Photos: the panel with each photo (crop, delete) and the uploader, opened from the photo strip. */
export function PhotoPanel({ count, children }: { count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-xs font-bold text-accent shadow">
        {pencil}{count ? `Photos · ${count}` : 'Add photos'}
      </button>
      {open && <Sheet label="Photos" onClose={() => setOpen(false)}><h2 className="text-lg font-extrabold">Photos</h2>{children}</Sheet>}
    </>
  );
}

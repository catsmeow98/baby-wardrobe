'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useTurnQueue } from '@/components/use-turn-queue';
import { BrandInput, ChoicePills, ColorPills } from '@/components/pickers';
import { CategoryPicker } from '@/components/category-picker';
import { ItemIcon, TypeIcon } from '@/components/item-icon';
import { LocalTime } from '@/components/local-time';
import { CameraCapture } from '@/components/camera-capture';
import { guessLine, piecesLeft } from '@/lib/trips';
import { groupCategories } from '@/lib/categories';
import { PhotoEditor } from '@/components/photo-editor';
import { TagSizeField, type TagValue } from '@/components/tag-size-field';
import { createClient } from '@/lib/supabase/client';
import { processPhoto, reasonOf, turnWithOriginal } from '@/lib/photo-client';
import { downloadOriginal, uploadPhoto } from '@/lib/photo-upload';
import { joinPhotoField, pathsOf } from '@/lib/photo-paths';
import { PHOTO_BUCKET } from '@/lib/photos';
import { detectColor } from '@/lib/color-detect';
import { TagInput } from '@/components/tag-input';
import { FormCard, MoreCard } from '@/components/form-card';
import { btnCls, btnGhostCls, inputCls, labelCls } from '@/components/ui';
import { GENDERS, STATUSES, sizeName } from '@/lib/db';
import type { CategoryRow, SizeLabelRow, SizeRow } from '@/lib/db';

const MAX_ROWS = 50;
const PHOTOS = 'photos';
const REVIEW = 'review';
const MORE = 'more';

/** A line of a shopping trip, as bulk add shows it: the received placeholder and what it holds. */
export interface TripLineView {
  itemId: string;
  categoryId: string;
  sizeId: string | null;
  labelId: string | null;
  qty: number;
  typeName: string;
  sizeLabel: string;
  icon: string;
}
/** "Add another like this": the item to start from, filled in as item 1. */
export interface BulkSeed {
  categoryId: string;
  name: string;
  brand: string;
  tagId: string | null;
  customTag: string | null;
  thruId: string | null;
  color: string | null;
  tags: string[];
}
interface Meta { match: string; qty: number }
export interface PickerHints { recentTypeIds: string[]; topBrands: string[] }
const NO_HINTS: PickerHints = { recentTypeIds: [], topBrands: [] };
const NO_META: Meta = { match: '', qty: 1 };

interface Row {
  id: number;
  photo: { path: string; originalPath?: string; preview: string; blob: Blob } | null;
  /** The main color guessed from the photo, offered as the item's color until the color is picked by hand (only when sure). */
  color?: string | null;
  /** When the color is not sure: quick picks to offer. */
  hints?: string[];
}

/**
 * Bulk add as a step-by-step wizard, like the goal survey. The first screen picks photos (and holds the details shared by every
 * item) and says when they have all loaded; Next then goes through one screen per photo, where the photo can be edited and the item filled in.
 * Every item stays in the one form (screens that are not showing are hidden, not removed), so the last screen's button sends
 * them all to bulkCreate as before. Field names carry the item's position (cat_0, name_1 and so on). The browser's Back button
 * steps back one screen.
 */
/**
 * "Details for every item": what is filled in here starts each item, and an item follows later changes here until that
 * field is changed on the item itself.
 */
export interface SharedValues { cat?: string; brand?: string; tag?: TagValue; thru?: string; color?: string }
const SharedCtx = createContext<{ shared: SharedValues; setShared: (fn: (s: SharedValues) => SharedValues) => void }>({ shared: {}, setShared: () => {} });

export function SharedDetails({ categories, labels, sizes, brands, topBrands = [] }: {
  categories: CategoryRow[]; labels: SizeLabelRow[]; sizes: SizeRow[]; brands: string[]; topBrands?: readonly string[];
}) {
  const { shared, setShared } = useContext(SharedCtx);
  const [useType, setUseType] = useState(Boolean(shared.cat));
  const tag = shared.tag ?? { tagId: '', custom: false, text: '' };
  return (
    <>
      <div className={`${labelCls} sm:col-span-2`}>
        <label className="flex items-center gap-2"><input type="checkbox" checked={useType} className="size-4 accent-accent"
          onChange={(e) => { setUseType(e.target.checked); if (!e.target.checked) setShared((x) => ({ ...x, cat: undefined })); }} />
          Same item type for every item</label>
        {useType && <CategoryPicker categories={categories} name="cat_shared" defaultId={shared.cat} onTypeChange={(t) => setShared((x) => ({ ...x, cat: t?.id }))} />}
      </div>
      <div className={labelCls} onInput={(e) => { const v = (e.target as HTMLInputElement).value; setShared((x) => ({ ...x, brand: v.trim() || undefined })); }}
        onClick={() => window.setTimeout(() => { const el = document.querySelector<HTMLInputElement>('input[name="brand_shared"]'); if (el) setShared((x) => ({ ...x, brand: el.value.trim() || undefined })); }, 0)}>
        <BrandInput brands={brands} name="brand_shared" top={topBrands} />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <TagSizeField labels={labels} value={tag} onChange={(t) => setShared((x) => ({ ...x, tag: t.tagId || (t.custom && t.text) ? t : undefined }))} tagName="tag_shared" customName="ctag_shared" className={labelCls} />
        <label className={labelCls}>Fits through
          <select className={inputCls} name="thru_shared" value={shared.thru ?? ''} onChange={(e) => setShared((x) => ({ ...x, thru: e.target.value || undefined }))}>
            <option value="">{tag.custom ? 'Same as the tag range' : 'Same as tag'}</option>
            {sizes.map((z) => <option key={z.id} value={z.id}>{sizeName(z)}</option>)}
          </select>
        </label>
      </div>
      <div className={`${labelCls} sm:col-span-2`}>
        <ColorPills name="color_shared" value={shared.color ?? ''} onChange={(v) => setShared((x) => ({ ...x, color: v || undefined }))} />
      </div>
      <label className={`${labelCls} sm:col-span-2`}>Notes
        <textarea className={inputCls} name="notes_shared" rows={2} maxLength={1000} placeholder="Added to every item" />
      </label>
    </>
  );
}

export function BulkBuilder({ userId, childId, categories, labels, sizes, brands, defaultTagId, removeBg = false, back, error: serverError, trip, tripGone = false, tagNames = [], seed, sharedNote, pickerHints = NO_HINTS, children }: {
  userId: string;
  childId: string;
  categories: CategoryRow[];
  labels: SizeLabelRow[];
  sizes: SizeRow[];
  brands: string[];
  defaultTagId: string;
  removeBg?: boolean;
  /** Where Exit goes. */
  back: string;
  /** A message from a failed save. */
  error?: string;
  /**
   * From a shopping trip: what was received. Each photo is matched to a line ("Which one is this?"), and a last screen asks
   * for a photo or a No photo tick for every piece, so the trip is done in one save.
   */
  trip?: { id: string; at: string; lines: TripLineView[] };
  /** The trip in the address is already done (or not this child's). */
  tripGone?: boolean;
  /** The account's tags, offered while typing an item's tags. */
  tagNames?: string[];
  /** Starts with one item filled in from this, on its own screen. */
  seed?: BulkSeed;
  /** Recent item types and most-used brands, as shortcuts on each item. */
  pickerHints?: PickerHints;
  /** A line shown under "Details for every item", so a preset there (such as the trip's tag) is not missed. */
  sharedNote?: string;
  /** The details shared by every item, shown on the first screen. */
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const [shared, setShared] = useState<SharedValues>({});
  const nextId = useRef(seed ? 1 : 0);
  const [rows, setRows] = useState<Row[]>(() => (seed ? [{ id: 0, photo: null }] : []));
  const [stepId, setStepId] = useState<string>(seed ? '0' : PHOTOS);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  // Items with a photo turn not saved yet: saving the batch waits for them, since a turn replaces the photo's file.
  const [turningRows, setTurningRows] = useState<number[]>([]);
  const rowCount = useRef(0);
  rowCount.current = rows.length;
  const file = useRef<HTMLInputElement>(null);
  const guard = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const sets = useRef(new Map<number, HTMLFieldSetElement>());
  // Trip matching: which received line each item is, and how many pieces it takes (one photo = one piece unless it is a pack).
  const lines = trip?.lines ?? [];
  const [meta, setMeta] = useState<Record<number, Meta>>({});
  const metaRef = useRef(meta);
  metaRef.current = meta;
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const usesOf = (rs: readonly Row[], m: Record<number, Meta>) => rs.map((r) => ({ itemId: m[r.id]?.match ?? '', qty: m[r.id]?.qty ?? 1 }));
  const left = piecesLeft(lines, usesOf(rows, meta));
  // For pieces with no photo, per trip line: add them as plain items, or leave them for later (they stay on the trip).
  const [leftover, setLeftover] = useState<Record<string, 'nophoto' | 'later' | 'notbought'>>({});
  // Each item's chosen item type name, for listing the extras (not from the trip) on the last screen.
  const [rowTypes, setRowTypes] = useState<Record<number, string>>({});
  /**
   * "Which one is this?" for an item, as one piece. When that line has no pieces left, it is swapped: the latest other item
   * on it takes this item's old answer (or Something else), so a wrong guess can always be fixed in one tap.
   */
  function choose(rowId: number, lineId: string) {
    setMeta((all) => {
      const mine = all[rowId] ?? NO_META;
      if (mine.match === lineId) return all;
      const next = { ...all, [rowId]: { match: lineId, qty: 1 } };
      const after = piecesLeft(lines, usesOf(rowsRef.current, next));
      if ((after.get(lineId) ?? 0) < 0) {
        const other = [...rowsRef.current].reverse().find((r) => r.id !== rowId && (all[r.id]?.match ?? '') === lineId);
        if (other) next[other.id] = { match: mine.match, qty: 1 };
      }
      return next;
    });
  }
  const [reviewError, setReviewError] = useState<string | null>(null);

  useEffect(() => {
    guard.current?.setCustomValidity(busy || turningRows.length ? 'Photos are still uploading. Wait a moment, then try again.' : '');
  }, [busy, turningRows.length]);

  // Screens: the photo screen, then one per item. A screen for an item that was removed falls back to the photo screen.
  // After the last item comes "Add more items?", then (from a trip) the check of the trip.
  const steps = [PHOTOS, ...rows.map((r) => String(r.id)), ...(rows.length ? [MORE] : []), ...(trip ? [REVIEW] : [])];
  const idx = Math.max(0, steps.indexOf(stepId));
  const current = steps[idx];
  const last = idx === steps.length - 1 && idx > 0;

  // The browser's Back button steps back through the screens.
  useEffect(() => {
    window.history.replaceState({ ...window.history.state, b: PHOTOS }, '');
    // Starting on a filled-in item: Back from it goes to the photo screen, not off the page.
    if (seed) window.history.pushState({ ...window.history.state, b: '0' }, '');
    const onPop = (e: PopStateEvent) => {
      const b = (e.state as { b?: string } | null)?.b;
      if (b) {
        setStepId(b);
        top.current?.parentElement?.scrollTo(0, 0);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const go = (id: string) => {
    setStepId(id);
    window.history.pushState({ ...window.history.state, b: id }, '');
    top.current?.parentElement?.scrollTo(0, 0);
  };

  const firstInvalid = (fs: HTMLFieldSetElement | undefined) =>
    fs ? Array.from(fs.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea')).find((el) => !el.checkValidity()) : undefined;
  /** Checks the fields on the screen showing now. Hidden screens cannot show the browser's message, so each is checked on Next. */
  const screenOk = () => {
    const bad = current === PHOTOS ? undefined : firstInvalid(sets.current.get(Number(current)));
    bad?.reportValidity();
    return !bad;
  };
  /** Before saving, finds any item still missing something (one reached by a thumbnail skips the checks) and shows it. */
  const allOk = () => {
    if (trip) {
      const over = lines.find((l) => (left.get(l.itemId) ?? 0) < 0);
      const open = lines.find((l) => (left.get(l.itemId) ?? 0) > 0 && !leftover[l.itemId]);
      const bad = over
        ? `More ${over.typeName} (${over.sizeLabel}) are matched than were bought. Change one of those photos to Something else, or untick its pack.`
        : open
          ? `${open.typeName} (${open.sizeLabel}) still has ${left.get(open.itemId)} without a photo: choose Add without a photo, Leave for later or Not purchased, or go back and match a photo.`
          : null;
      setReviewError(bad);
      if (bad) {
        if (current !== REVIEW) go(REVIEW);
        return false;
      }
    }
    for (const r of rows) {
      const bad = firstInvalid(sets.current.get(r.id));
      if (!bad) continue;
      if (String(r.id) !== current) go(String(r.id));
      setTimeout(() => bad.reportValidity(), 50);
      return false;
    }
    return true;
  };
  // Add more items: the photo screen's Next then goes to the first item added after this point, not back to item 1.
  const [resumeFrom, setResumeFrom] = useState<number | null>(null);
  const addMore = () => {
    setResumeFrom(nextId.current);
    setDone(null);
    go(PHOTOS);
  };
  const next = () => {
    if (!screenOk()) return;
    if (current === PHOTOS && resumeFrom !== null) {
      const fresh = rows.find((r) => r.id >= resumeFrom);
      go(fresh ? String(fresh.id) : MORE);
      return;
    }
    go(steps[idx + 1]);
  };

  // Photos are processed one batch at a time, in order, so camera shots taken quickly queue up instead of overlapping.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [camera, setCamera] = useState(false);
  const camShots = useRef(0);
  const addFiles = (files: File[], quiet = false) => {
    queue.current = queue.current.then(() => processFiles(files, quiet)).catch((err) => console.error('Photo batch failed', err));
  };
  function onPhotos(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length) addFiles(files);
  }
  /** Camera closed: once its photos have all been processed, say so (as after choosing photos). */
  function closeCamera() {
    setCamera(false);
    const n = camShots.current;
    camShots.current = 0;
    if (n) queue.current = queue.current.then(() => {
      setBusy(null);
      setDone(`${n === 1 ? 'Your photo is uploaded.' : `All ${n} photos are uploaded.`} Tap Next to ${trip ? 'match each one to what you bought' : 'fill in the details'}.`);
    });
  }

  async function processFiles(files: File[], quiet: boolean) {
    if (files.length === 0) return;
    if (!quiet) setDone(null);
    setError(null);
    const supabase = createClient();
    let skipped = 0;
    const problems: string[] = [];
    let added = 0;
    const startRows = rowCount.current;
    for (let k = 0; k < files.length; k++) {
      if (startRows + added >= MAX_ROWS) {
        setError(`You can add up to ${MAX_ROWS} items at a time, so the rest of the photos were skipped. Save these, then add the rest.`);
        break;
      }
      setBusy(`${removeBg ? 'Processing' : 'Uploading'} photo ${k + 1} of ${files.length}…`);
      let blob: Blob;
      let original: Blob | undefined;
      try {
        const done = await processPhoto(files[k], removeBg, (text) => setBusy(`Photo ${k + 1} of ${files.length}: ${text}`));
        blob = done.blob;
        if (done.cutout) original = done.original;
      } catch (err) {
        console.error('Photo could not be read', err);
        problems.push(`Photo ${k + 1}: could not be read (${reasonOf(err).slice(0, 160)})`);
        skipped++;
        continue;
      }
      // The original is stored with the cutout, so Restore works later. It is not kept in memory.
      const ref = await uploadPhoto(supabase, userId, childId, blob, original, (m) => problems.push(`Photo ${k + 1}: ${m.slice(0, 200)}`));
      if (!ref) {
        if (problems.length < skipped + 1) problems.push(`Photo ${k + 1}: upload failed`);
        skipped++;
        continue;
      }
      const id = nextId.current++;
      added++;
      // From a trip, each new photo starts as the next piece still to match, in the trip's order. Worked out per photo, so
      // matches changed on items already being filled in (while the rest process) are taken into account.
      const g = guessLine(lines, piecesLeft(lines, usesOf(rowsRef.current, metaRef.current)));
      if (g) {
        metaRef.current = { ...metaRef.current, [id]: { match: g, qty: 1 } };
        setMeta((m) => ({ ...m, [id]: { match: g, qty: 1 } }));
      }
      const row: Row = { id, photo: { ...ref, preview: URL.createObjectURL(blob), blob } };
      rowsRef.current = [...rowsRef.current, row];
      setRows((list) => [...list, row]);
      void guessColor(id, blob);
    }
    setBusy(null);
    if (skipped) setError(`${skipped} photo${skipped > 1 ? 's' : ''} could not be added. ${problems.join(' · ')}`);
    else if (quiet) return;
    // Say they are all in and wait for Next, rather than jumping ahead.
    else if (added) setDone(`${added === 1 ? 'Your photo is uploaded.' : `All ${added} photos are uploaded.`} Tap Next to ${trip ? 'match each one to what you bought' : added === 1 ? 'fill in its details' : 'fill in the details'}.`);
  }

  /** Guesses the item's color from its photo, in the background. */
  async function guessColor(id: number, blob: Blob) {
    const c = await detectColor(blob);
    setRows((list) => list.map((r) => (r.id === id && r.photo?.blob === blob ? { ...r, color: c.color, hints: c.hints } : r)));
  }

  // Replacing or adding an item's photo on its own screen: progress text per item.
  const [rowBusy, setRowBusy] = useState<Record<number, string | null>>({});
  const [rowError, setRowError] = useState<Record<number, string | null>>({});
  /** Puts a new photo on an item (processed like the others), and deletes the one it replaces. */
  async function replacePhoto(row: Row, f: File) {
    setRowError((m) => ({ ...m, [row.id]: null }));
    setRowBusy((m) => ({ ...m, [row.id]: removeBg ? 'Processing the photo…' : 'Uploading the photo…' }));
    try {
      const done = await processPhoto(f, removeBg, (text) => setRowBusy((m) => ({ ...m, [row.id]: text })));
      const supabase = createClient();
      const ref = await uploadPhoto(supabase, userId, childId, done.blob, done.cutout ? done.original : undefined);
      if (!ref) throw new Error('The photo could not be uploaded. Check your connection and try again.');
      const old = rowsRef.current.find((r) => r.id === row.id)?.photo ?? null;
      setRows((list) => list.map((r) => (r.id === row.id ? { ...r, photo: { ...ref, preview: URL.createObjectURL(done.blob), blob: done.blob }, color: undefined, hints: undefined } : r)));
      void guessColor(row.id, done.blob);
      if (old) {
        URL.revokeObjectURL(old.preview);
        await supabase.storage.from(PHOTO_BUCKET).remove(pathsOf(old)).catch(() => undefined);
      }
    } catch (err) {
      console.error('Photo could not be replaced', err);
      setRowError((m) => ({ ...m, [row.id]: err instanceof Error && err.message.startsWith('The photo') ? err.message : `The photo could not be added (${reasonOf(err).slice(0, 160)}).` }));
    } finally {
      setRowBusy((m) => ({ ...m, [row.id]: null }));
    }
  }
  /** Takes the photo off an item, keeping the item. */
  async function removePhoto(row: Row) {
    const old = row.photo;
    if (!old) return;
    setRows((list) => list.map((r) => (r.id === row.id ? { ...r, photo: null, color: undefined, hints: undefined } : r)));
    URL.revokeObjectURL(old.preview);
    await createClient().storage.from(PHOTO_BUCKET).remove(pathsOf(old)).catch(() => undefined);
  }

  const addBlank = () => {
    if (rowCount.current >= MAX_ROWS) return;
    const id = nextId.current++;
    setRows((list) => [...list, { id, photo: null }]);
    go(String(id));
  };

  async function removeRow(row: Row, fromPhotos = false) {
    const at = rows.findIndex((r) => r.id === row.id);
    const rest = rows.filter((r) => r.id !== row.id);
    setRows(rest);
    // Stay in place: on the photo screen stay there; on an item's screen show the item that takes its spot, or the one before it.
    const stay = fromPhotos ? undefined : rest[at] ?? rest[at - 1];
    setStepId(stay ? String(stay.id) : PHOTOS);
    window.history.replaceState({ ...window.history.state, b: stay ? String(stay.id) : PHOTOS }, '');
    if (row.photo) {
      URL.revokeObjectURL(row.photo.preview);
      await createClient().storage.from(PHOTO_BUCKET).remove(pathsOf(row.photo));
    }
  }

  /** Uploads the edited photo for an item (and its matching original), swaps it in, and deletes the files it replaces. */
  async function savePhoto(row: Row, result: Blob, original?: Blob) {
    if (!row.photo) return;
    const supabase = createClient();
    const ref = await uploadPhoto(supabase, userId, childId, result, original);
    if (!ref) throw new Error('upload');
    const old = row.photo;
    URL.revokeObjectURL(old.preview);
    setRows((list) => list.map((r) => (r.id === row.id ? { ...r, photo: { ...ref, preview: URL.createObjectURL(result), blob: result } } : r)));
    await supabase.storage.from(PHOTO_BUCKET).remove(pathsOf(old));
  }

  /** Leaving throws the batch away, so ask first when there is something to lose, and delete its uploaded photos. */
  async function exit(e: React.MouseEvent) {
    e.preventDefault();
    if (busy !== null || rows.length > 0) {
      if (!window.confirm(trip
        ? 'Leave for now? This trip stays on your Home screen to finish later. Photos added here are not kept.'
        : 'Leave adding items? Your progress will be lost and nothing will be added to the closet.')) return;
      const paths = rows.flatMap((r) => (r.photo ? pathsOf(r.photo) : []));
      if (paths.length) await createClient().storage.from(PHOTO_BUCKET).remove(paths).catch(() => undefined);
    }
    router.push(back);
  }

  const label = current === PHOTOS ? 'Photos' : current === REVIEW ? 'Check the trip' : current === MORE ? 'Add more?' : `Item ${idx} of ${rows.length}`;
  const tripPieces = lines.reduce((a, l) => a + l.qty, 0);
  // On the last ready item (or the photo screen with none ready) while photos are still coming: Next would skip past them.
  const waitForMore = rows.length === 0 || current === String(rows[rows.length - 1]?.id) || (current === PHOTOS && resumeFrom !== null && !rows.some((r) => r.id >= resumeFrom));
  const [camAlready, setCamAlready] = useState(0);
  // The keyboard's Enter (Go) key never saves the batch; it closes the keyboard. Only the save button saves.
  const noEnter = (e: React.KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (e.key === 'Enter' && t instanceof HTMLInputElement && t.type !== 'submit' && t.type !== 'button') {
      e.preventDefault();
      t.blur();
    }
  };

  return (
    <SharedCtx.Provider value={{ shared, setShared }}>
    <div className="fixed inset-0 z-50 overflow-y-auto bg-bg pr-0! pt-[var(--safe-top)]" onKeyDown={noEnter}>
      <div ref={top} className="mx-auto flex max-w-xl flex-col gap-5 px-4 pb-[calc(8rem+var(--safe-bottom))] pt-3">
        <input type="hidden" name="rows" value={rows.length} />
        {/* Blocks submit while photos upload. Not read-only, because read-only fields skip validation. */}
        <input ref={guard} className="sr-only" tabIndex={-1} aria-hidden="true" value="ok" onChange={() => undefined} required />

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-sm text-muted">
            <span>Add items · {label}</span>
            <Link href={back} className="underline" onClick={exit}>Exit</Link>
          </div>
          <div role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={idx + 1} aria-label="Add items progress" className="h-2 overflow-hidden rounded-full bg-line">
            <span className="block h-full rounded-full bg-accent transition-all" style={{ width: `${((idx + 1) / steps.length) * 100}%` }} />
          </div>
        </div>

        <section hidden={current !== PHOTOS} className="flex flex-col gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold">Add photos</h1>
            <p className="text-muted">Choose photos of your items, one photo per item. When they have loaded you go through them one at a time to fill in the details. Quantity above 1 makes a group, like a 5-pack.</p>
          </div>
          {serverError && <p role="alert" className="text-sm font-medium text-bad">{serverError}</p>}
          {tripGone && <p role="status" className="rounded-lg bg-warn-soft p-3 text-sm text-warn">That shopping trip is already done, so these items are added on their own.</p>}
          {trip && (
            <div className="rounded-xl border border-accent bg-accent-soft p-3">
              <p className="text-sm">Shopping trip · <b><LocalTime iso={trip.at} /></b></p>
              <ul className="mt-1 flex flex-col gap-1">
                {lines.map((l) => (
                  <li key={l.itemId} className="flex items-center gap-2 text-sm">
                    <ItemIcon itemKey={l.icon} size={20} className="shrink-0 text-accent" />
                    <span className="flex-1">{l.qty} × {l.typeName} <span className="text-muted">{l.sizeLabel}</span></span>
                    <span className="text-xs text-muted tabular-nums">{l.qty - Math.max(0, left.get(l.itemId) ?? 0)} of {l.qty} matched</span>
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-muted">One photo per piece. A pack in one photo can be marked as the whole pack. Anything without a photo gets a No photo tick at the end.</p>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <input ref={file} type="file" accept="image/*" multiple className="sr-only" onChange={onPhotos} aria-label="Choose photos, one per item" />
            <button type="button" className={btnCls} disabled={busy !== null || rows.length >= MAX_ROWS} onClick={() => file.current?.click()}>
              {busy ?? (rows.length ? 'Choose more photos' : 'Choose photos')}
            </button>
            <button type="button" className={btnGhostCls} disabled={rows.length >= MAX_ROWS} onClick={() => { setDone(null); setCamAlready(rows.filter((r) => r.photo).length); setCamera(true); }}>Take photos</button>
            {busy === null && rows.length < MAX_ROWS && <button type="button" className="tap text-sm text-accent underline" onClick={addBlank}>Add an item without a photo</button>}
          </div>
          {busy !== null && rows.length > 0 && <p className="text-sm text-muted">You can tap Next and start filling in the items that are ready while the rest process.</p>}
          {error && <p role="alert" className="text-sm text-bad">{error}</p>}
          {done && !busy && <p role="status" className="rounded-lg bg-good-soft p-3 text-sm font-medium text-good">✓ {done}</p>}
          {rows.length > 0 && (
            <ul className="flex flex-wrap gap-3 pt-1.5" aria-label="Items so far">
              {rows.map((r, pos) => (
                <li key={r.id} className="relative">
                  <button type="button" className="flex size-16 items-center justify-center overflow-hidden rounded-lg border border-line bg-surface text-xs text-muted" onClick={() => go(String(r.id))} aria-label={`Go to item ${pos + 1}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {r.photo ? <img src={r.photo.preview} alt="" className="size-full object-cover" /> : `Item ${pos + 1}`}
                  </button>
                  <button type="button" onClick={() => removeRow(r, true)} aria-label={`Remove item ${pos + 1}`}
                    className="absolute -right-1.5 -top-1.5 flex size-6 items-center justify-center rounded-full border border-line bg-bg text-xs font-bold text-bad shadow">✕</button>
                </li>
              ))}
            </ul>
          )}
          <details className="rounded-xl border border-line bg-surface p-4">
            <summary className="cursor-pointer font-medium">Details for every item <span className="text-sm font-normal text-muted">(tags, status, gender)</span>
              {sharedNote && <span className="mt-0.5 block text-sm font-normal text-muted">{sharedNote}</span>}
            </summary>
            <div className="mt-3">{children}</div>
          </details>
        </section>

        {rows.map((row, pos) => (
          <BulkRow key={row.id} row={row} pos={pos} hidden={current !== String(row.id)} onRemove={() => removeRow(row)} onSavePhoto={(r, o) => savePhoto(row, r, o)}
            onReplace={(f) => replacePhoto(row, f)} onRemovePhoto={() => removePhoto(row)} photoBusy={rowBusy[row.id] ?? null} photoError={rowError[row.id] ?? null}
            onEditor={setEditorOpen} onTurning={(on) => setTurningRows((l) => (on ? (l.includes(row.id) ? l : [...l, row.id]) : l.filter((x) => x !== row.id)))} setRef={(el) => (el ? sets.current.set(row.id, el) : sets.current.delete(row.id))} userId={userId} childId={childId}
            categories={categories} labels={labels} sizes={sizes} defaultTagId={defaultTagId} brands={brands} removeBg={removeBg} tagNames={tagNames}
            tripLines={trip ? lines : undefined} left={left} meta={meta[row.id] ?? NO_META} onMeta={(m) => setMeta((all) => ({ ...all, [row.id]: m }))}
            onChoose={(lineId) => choose(row.id, lineId)}
            onTypeName={(n) => setRowTypes((t) => (t[row.id] === n ? t : { ...t, [row.id]: n }))}
            seed={row.id === 0 ? seed : undefined} pickerHints={pickerHints} />
        ))}

        {rows.length > 0 && (
          <section hidden={current !== MORE} className="flex flex-col gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold">Add more items?</h1>
              <p className="text-muted">{rows.length} item{rows.length === 1 ? '' : 's'} so far. Add more, or carry on to {trip ? 'check the trip' : 'add them to the closet'}.</p>
            </div>
            <ul className="flex flex-wrap gap-2" aria-label="Items so far">
              {rows.map((r, pos) => (
                <li key={r.id}>
                  <button type="button" className="flex size-14 items-center justify-center overflow-hidden rounded-lg border border-line bg-surface text-xs text-muted" onClick={() => go(String(r.id))} aria-label={`Go to item ${pos + 1}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {r.photo ? <img src={r.photo.preview} alt="" className="size-full object-cover" /> : `#${pos + 1}`}
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button type="button" className={btnCls} disabled={rows.length >= MAX_ROWS} onClick={addMore}>Yes, add more</button>
              <button type="button" className={btnGhostCls} disabled={busy !== null}
                onClick={(e) => { if (trip) go(REVIEW); else if (allOk()) e.currentTarget.form?.requestSubmit(); }}>
                {trip ? 'No, check the trip' : `No, add ${rows.length} item${rows.length === 1 ? '' : 's'} to closet`}
              </button>
            </div>
            {rows.length >= MAX_ROWS && <p className="text-sm text-muted">You can add up to {MAX_ROWS} items at a time. Save these first, then add more.</p>}
          </section>
        )}

        {trip && (
          <section hidden={current !== REVIEW} className="flex flex-col gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold">Check the trip</h1>
              <p className="text-muted">Pieces without a photo can be added without one, or left for later (the trip stays on your Home screen).</p>
            </div>
            <ul className="flex flex-col gap-2">
              {lines.map((l) => {
                const n = left.get(l.itemId) ?? 0;
                return (
                  <li key={l.itemId} className="flex flex-col gap-1 rounded-xl border border-line bg-surface p-3">
                    <span className="flex items-center gap-2">
                      <ItemIcon itemKey={l.icon} size={22} className="shrink-0 text-accent" />
                      <b className="flex-1">{l.qty} × {l.typeName} <span className="font-normal text-muted">{l.sizeLabel}</span></b>
                    </span>
                    {n === 0 && <span className="text-sm text-good">✓ Every piece has a photo</span>}
                    {n < 0 && <span className="text-sm text-bad">{-n} more matched than were bought</span>}
                    {n > 0 && (
                      <fieldset className="flex flex-col gap-1 text-sm">
                        <legend className="mb-1">{n} without a photo:</legend>
                        {leftover[l.itemId] === 'nophoto' && <input type="hidden" name="nophoto" value={`${l.itemId}:${n}`} />}
                        {leftover[l.itemId] === 'notbought' && <input type="hidden" name="notbought" value={`${l.itemId}:${n}`} />}
                        <label className="flex items-center gap-2">
                          <input type="radio" name={`leftover_${l.itemId}`} checked={leftover[l.itemId] === 'nophoto'}
                            onChange={() => { setLeftover((x) => ({ ...x, [l.itemId]: 'nophoto' })); setReviewError(null); }} className="size-4 accent-accent" />
                          Add {n === 1 ? 'it' : 'them'} without a photo
                        </label>
                        <label className="flex items-center gap-2">
                          <input type="radio" name={`leftover_${l.itemId}`} checked={leftover[l.itemId] === 'later'}
                            onChange={() => { setLeftover((x) => ({ ...x, [l.itemId]: 'later' })); setReviewError(null); }} className="size-4 accent-accent" />
                          Leave for later
                        </label>
                        <label className="flex items-center gap-2">
                          <input type="radio" name={`leftover_${l.itemId}`} checked={leftover[l.itemId] === 'notbought'}
                            onChange={() => { setLeftover((x) => ({ ...x, [l.itemId]: 'notbought' })); setReviewError(null); }} className="size-4 accent-accent" />
                          Not purchased (take {n === 1 ? 'it' : 'them'} off the trip; still needed)
                        </label>
                      </fieldset>
                    )}
                  </li>
                );
              })}
            </ul>
            {rows.some((r) => !(meta[r.id]?.match)) && (
              <div className="flex flex-col gap-2">
                <h2 className="font-display text-lg font-bold">Extra items</h2>
                <p className="-mt-1 text-sm text-muted">Not from this shopping trip. They are added as well.</p>
                <ul className="flex flex-col gap-2">
                  {rows.map((r, pos) => (meta[r.id]?.match ? null : (
                    <li key={r.id}>
                      <button type="button" onClick={() => go(String(r.id))} className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface p-2 text-left">
                        <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-line/60 text-xs text-muted">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {r.photo ? <img src={r.photo.preview} alt="" className="size-full object-contain" /> : `#${pos + 1}`}
                        </span>
                        <span className="flex-1"><b>{rowTypes[r.id] ?? 'Item'}</b>{(meta[r.id]?.qty ?? 1) > 1 ? ` ×${meta[r.id]!.qty}` : ''} <span className="text-sm text-muted">· item {pos + 1}</span></span>
                        <span className="tap text-sm text-accent underline">Change</span>
                      </button>
                    </li>
                  )))}
                </ul>
              </div>
            )}
            {reviewError && <p role="alert" className="text-sm text-bad">{reviewError}</p>}
          </section>
        )}
      </div>

      {camera && (
        <CameraCapture status={busy} planned={trip ? tripPieces : undefined} already={camAlready}
          onShot={(f) => { camShots.current += 1; addFiles([f], true); }}
          onClose={closeCamera} />
      )}

      {/* Hidden while the photo editor is open, so it does not cover the editor's buttons. */}
      <div hidden={editorOpen} className="fixed inset-x-0 bottom-0 z-[60] border-t border-line bg-bg px-3 pt-3 pb-[calc(0.75rem+var(--safe-bottom))]">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          {idx > 0 ? <button type="button" className={btnGhostCls} onClick={() => window.history.back()}>Back</button> : <Link className={btnGhostCls} href={back} onClick={exit}>Exit</Link>}
          <span className="flex-1" />
          {busy !== null && current !== PHOTOS && <span role="status" className="min-w-0 truncate text-xs text-muted">{busy}</span>}
          {last ? (
            // Not a submit button: a tap on Next that lands here would otherwise finish as a save, because the browser decides what
            // a tap does after React has already swapped the button. This one saves only from its own tap, through requestSubmit.
            <button key="save" type="button" className={btnCls} disabled={busy !== null} onClick={(e) => { if (allOk()) e.currentTarget.form?.requestSubmit(); }}>{busy !== null ? 'Waiting for photos…' : trip ? 'Save to closet' : `Add ${rows.length} item${rows.length === 1 ? '' : 's'} to closet`}</button>
          ) : (
            // While photos are still processing, items that are ready can be filled in; only the step past the last ready item waits.
            <button key="next" type="button" className={btnCls} onClick={next} disabled={steps.length <= 1 || (busy !== null && waitForMore)}>{busy !== null && waitForMore ? 'Next photo processing…' : 'Next'}</button>
          )}
        </div>
      </div>
    </div>
    </SharedCtx.Provider>
  );
}

function BulkRow({ row, pos, hidden, onRemove, onSavePhoto, onReplace, onRemovePhoto, photoBusy, photoError, onEditor, onTurning, setRef, userId, childId, categories, labels, sizes, defaultTagId, brands, removeBg, tagNames, tripLines, left, meta, onMeta, onChoose, onTypeName, seed, pickerHints }: {
  row: Row;
  pos: number;
  hidden: boolean;
  onRemove: () => void;
  onReplace: (file: File) => void;
  onRemovePhoto: () => void;
  photoBusy: string | null;
  photoError: string | null;
  onEditor: (open: boolean) => void;
  onTurning: (on: boolean) => void;
  setRef: (el: HTMLFieldSetElement | null) => void;
  onSavePhoto: (result: Blob, original?: Blob) => Promise<void>;
  userId: string;
  childId: string;
  categories: CategoryRow[];
  labels: SizeLabelRow[];
  sizes: SizeRow[];
  defaultTagId: string;
  brands: string[];
  removeBg: boolean;
  tagNames: string[];
  /** From a shopping trip: its lines, the pieces left on each, and which line this item is. */
  tripLines?: TripLineView[];
  left: ReadonlyMap<string, number>;
  meta: Meta;
  onMeta: (m: Meta) => void;
  onChoose: (lineId: string) => void;
  onTypeName: (name: string) => void;
  seed?: BulkSeed;
  pickerHints: PickerHints;
}) {
  const line = tripLines?.find((l) => l.itemId === meta.match);
  const { shared } = useContext(SharedCtx);
  // Fields this item changed itself; the rest follow "Details for every item".
  const own = useRef({ cat: Boolean(seed || line), brand: Boolean(seed?.brand), tag: Boolean(seed || line), thru: Boolean(seed?.thruId) });
  const [tag, setTagRaw] = useState<TagValue>(() => (seed
    ? seed.customTag ? { tagId: '', custom: true, text: seed.customTag.replace(/M$/i, '') } : { tagId: seed.tagId ?? '', custom: false, text: '' }
    : line?.labelId ? { tagId: line.labelId, custom: false, text: '' } : shared.tag ?? { tagId: defaultTagId, custom: false, text: '' }));
  const setTag = (t: TagValue) => { own.current.tag = true; setTagRaw(t); };
  useEffect(() => { if (!own.current.tag && shared.tag) setTagRaw(shared.tag); }, [shared.tag]);
  const [thru, setThru] = useState(seed?.thruId ?? shared.thru ?? '');
  useEffect(() => { if (!own.current.thru) setThru(shared.thru ?? ''); }, [shared.thru]);
  const [editing, setEditingState] = useState(false);
  const setEditing = (open: boolean) => {
    setEditingState(open);
    onEditor(open);
  };
  const [original, setOriginal] = useState<Blob | undefined>();
  const [opening, setOpening] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  // The chosen item type, for the placeholder icon of an item without a photo. Starts where the picker starts.
  const [type, setType] = useState<CategoryRow | undefined>(() => (line && categories.find((c) => c.id === line.categoryId)) || (seed && categories.find((c) => c.id === seed.categoryId)) || categories.find((c) => c.id === shared.cat) || groupCategories(categories)[0]?.items[0]);
  useEffect(() => { if (!own.current.cat && shared.cat) setType(categories.find((c) => c.id === shared.cat)); }, [shared.cat]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => onTypeName(type?.name ?? 'New item type'), [type?.name]); // eslint-disable-line react-hooks/exhaustive-deps
  // Whenever this item's trip line changes (its own tap, or a swap from another item), fill in that type and tag size.
  const firstMatch = useRef(true);
  useEffect(() => {
    if (firstMatch.current) {
      firstMatch.current = false;
      return;
    }
    if (!line) return;
    setTag({ tagId: line.labelId ?? defaultTagId, custom: false, text: '' });
    setType(categories.find((c) => c.id === line.categoryId));
  }, [meta.match]); // eslint-disable-line react-hooks/exhaustive-deps
  // Pieces this item could take on its line: what is left there plus what it already holds.
  const avail = line ? (left.get(line.itemId) ?? 0) + meta.qty : 0;
  // Matched to a trip line but then given another item type or tag size: ask whether it is still that piece.
  const tagSize = tag.custom ? null : (labels.find((l) => l.id === tag.tagId)?.size_id ?? null);
  const differs = Boolean(line && ((type && type.id !== line.categoryId) || (line.sizeId && tagSize !== line.sizeId)));
  const diffKey = `${meta.match}|${type?.id ?? ''}|${tag.custom ? `c:${tag.text}` : tag.tagId}`;
  const [sameOk, setSameOk] = useState('');
  // Color: the guess from the photo fills it in until the color is picked by hand.
  const [color, setColor] = useState(seed?.color ?? '');
  const picked = useRef(Boolean(seed?.color));
  // A color for every item wins over the photo's guess, until one is picked here.
  useEffect(() => { if (!picked.current && shared.color) setColor(shared.color); }, [shared.color]);
  useEffect(() => {
    if (!picked.current) setColor(shared.color ?? row.color ?? '');
  }, [row.color]);
  const [snapping, setSnapping] = useState(false);
  const chooser = useRef<HTMLInputElement>(null);
  const photoTools = (
    <>
      <input ref={chooser} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label="Choose a photo"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onReplace(f); }} />
      {snapping && <CameraCapture multiple={false} onShot={onReplace} onClose={() => setSnapping(false)} />}
    </>
  );

  // Turns show at once; quick taps are saved together once they stop. The stored original turns too, so Restore lines up.
  const turns = useTurnQueue(async (q) => {
    if (!row.photo) return;
    const { path, originalPath, blob } = row.photo;
    const sameFile = originalPath === path;
    let original: Blob | undefined;
    if (originalPath && !sameFile) {
      original = (await downloadOriginal(createClient(), originalPath)) ?? undefined;
      if (!original) throw new Error('original');
    }
    const done = await turnWithOriginal(blob, original, sameFile, q);
    await onSavePhoto(done.result, done.original);
  });
  const turning = turns.saving || turns.shown !== 0;
  useEffect(() => onTurning(turning), [turning]); // eslint-disable-line react-hooks/exhaustive-deps
  const frame = useRef<HTMLDivElement>(null);

  /** Opens the editor. The stored original (if there is one) is fetched first, so Restore works. */
  async function openEditor() {
    if (!row.photo) return;
    setEditError(null);
    setOpening(true);
    let found: Blob | null = null;
    if (row.photo.originalPath) found = await downloadOriginal(createClient(), row.photo.originalPath);
    setOpening(false);
    if (row.photo.originalPath && !found) {
      setEditError('The original photo could not be loaded. Check your connection and try again.');
      return;
    }
    setOriginal(found ?? undefined);
    setEditing(true);
  }
  return (
    <fieldset ref={setRef} hidden={hidden} className="flex min-w-0 flex-col gap-3">
      <legend className="mb-1 font-display text-2xl font-bold">Item {pos + 1}</legend>
      {row.photo && (
        <div className="flex flex-col items-center gap-1.5">
          <input type="hidden" name={`photo_${pos}`} value={joinPhotoField(row.photo.path, row.photo.originalPath)} />
          <div className="relative w-full">
            {/* The frame stays put; only the picture turns inside it (scaled to fit when sideways), so nothing jumps. */}
            <div ref={frame} className="h-72 w-full overflow-hidden rounded-xl border border-line bg-surface">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={row.photo.preview} alt={`Photo for item ${pos + 1}`} style={turns.styleIn(frame.current?.clientWidth, frame.current?.clientHeight)} className="size-full object-contain" />
            </div>
            <div className="absolute bottom-2 right-2 flex gap-1.5">
              <button type="button" className="flex size-11 items-center justify-center rounded-full border border-line bg-surface text-lg" disabled={opening} onClick={() => turns.turn(-1)} aria-label="Turn left">↺</button>
              <button type="button" className="flex size-11 items-center justify-center rounded-full border border-line bg-surface text-lg" disabled={opening} onClick={() => turns.turn(1)} aria-label="Turn right">↻</button>
            </div>
          </div>
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-1">
            <button type="button" className="tap text-sm text-accent underline" disabled={opening || turning} onClick={openEditor}>{opening ? 'Opening…' : 'Edit photo'}</button>
            <button type="button" className="tap text-sm text-accent underline" disabled={photoBusy !== null || turning} onClick={() => setSnapping(true)}>Retake</button>
            <button type="button" className="tap text-sm text-accent underline" disabled={photoBusy !== null || turning} onClick={() => chooser.current?.click()}>Choose another</button>
            <button type="button" className="tap text-sm text-bad underline" disabled={photoBusy !== null || turning} onClick={onRemovePhoto}>Remove</button>
          </div>
          {photoBusy && <p role="status" className="text-xs text-muted">{photoBusy}</p>}
          {photoError && <p role="alert" className="text-sm text-bad">{photoError}</p>}
          {turns.saving && <p role="status" className="text-xs text-muted">Saving the turn…</p>}
          {(editError ?? turns.error) && <p role="alert" className="text-sm text-bad">{editError ?? turns.error}</p>}
          {editing && <PhotoEditor blob={row.photo.blob} original={original} onSave={async (r, o) => { await onSavePhoto(r, o); setEditing(false); }} onCancel={() => setEditing(false)} />}
        </div>
      )}
      {!row.photo && (
        <div className="flex flex-col items-center gap-2">
          <span className="flex size-32 items-center justify-center rounded-xl border border-line bg-surface text-accent"><TypeIcon type={type} size={72} /></span>
          <div className="flex flex-wrap justify-center gap-3">
            <button type="button" className={btnGhostCls} disabled={photoBusy !== null} onClick={() => setSnapping(true)}>Take a photo</button>
            <button type="button" className={btnGhostCls} disabled={photoBusy !== null} onClick={() => chooser.current?.click()}>Choose a photo</button>
          </div>
          {photoBusy && <p role="status" className="text-xs text-muted">{photoBusy}</p>}
          {photoError && <p role="alert" className="text-sm text-bad">{photoError}</p>}
        </div>
      )}
      {photoTools}
      {tripLines && (
        <div className="flex flex-col gap-2 rounded-xl border border-accent bg-accent-soft p-3">
          <input type="hidden" name={`match_${pos}`} value={meta.match} />
          <p className="font-medium">Which one is this?</p>
          <div className="flex flex-wrap gap-2">
            {tripLines.map((l) => {
              const on = meta.match === l.itemId;
              const free = (left.get(l.itemId) ?? 0) + (on ? meta.qty : 0);
              return (
                <button key={l.itemId} type="button" aria-pressed={on} onClick={() => onChoose(l.itemId)}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm ${on ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface'}`}>
                  <ItemIcon itemKey={l.icon} size={18} />
                  {l.typeName} {l.sizeLabel}
                  <span className="text-xs opacity-80">· {on ? `${Math.max(0, left.get(l.itemId) ?? 0)} left` : free > 0 ? `${free} left` : 'swap'}</span>
                </button>
              );
            })}
            <button type="button" aria-pressed={!meta.match} onClick={() => onMeta({ match: '', qty: meta.qty })}
              className={`rounded-full border px-3 py-1.5 text-sm ${!meta.match ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface'}`}>Something else</button>
          </div>
          {line && avail > 1 && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={meta.qty > 1} onChange={(e) => onMeta({ match: meta.match, qty: e.target.checked ? avail : 1 })} className="size-4 accent-accent" />
              This photo is the whole pack ({avail} pieces)
            </label>
          )}
        </div>
      )}
      <label className={labelCls}>Name
        <input className={inputCls} name={`name_${pos}`} maxLength={160} defaultValue={seed?.name ?? ''} placeholder="Optional: made from brand and item type" />
      </label>
      <FormCard title="What is it">
        {/* Re-made when the trip line changes, so the item type follows "Which one is this?". */}
        <CategoryPicker key={`${row.id}:${meta.match}:${own.current.cat ? '' : shared.cat ?? ''}`} categories={categories} name={`cat_${pos}`} defaultId={line?.categoryId ?? seed?.categoryId ?? (own.current.cat ? type?.id : shared.cat ?? type?.id)} allowNew
          onTypeChange={(t) => { own.current.cat = true; setType(t); }} recentIds={pickerHints.recentTypeIds} />
        <div className={labelCls} onInput={() => { own.current.brand = true; }}>
          <BrandInput key={own.current.brand ? 'own' : `s:${shared.brand ?? ''}`} brands={brands} name={`brand_${pos}`} defaultValue={seed?.brand ?? (own.current.brand ? '' : shared.brand ?? '')} top={pickerHints.topBrands} />
        </div>
      </FormCard>
      <FormCard title="Size">
        <div className="grid grid-cols-2 gap-2.5">
          <TagSizeField labels={labels} value={tag} onChange={setTag} tagName={`tag_${pos}`} customName={`ctag_${pos}`} className={labelCls} />
          <label className={labelCls}>Fits through
            <select className={inputCls} name={`thru_${pos}`} value={thru} onChange={(e) => { own.current.thru = true; setThru(e.target.value); }}>
              <option value="">{tag.custom ? 'Same as the tag range' : 'Same as tag'}</option>
              {sizes.map((s) => <option key={s.id} value={s.id}>{sizeName(s)}</option>)}
            </select>
          </label>
        </div>
        {line && differs && sameOk !== diffKey && (
          <div role="alert" className="flex flex-col gap-2 rounded-xl border border-warn bg-warn-soft p-3 text-sm text-warn">
            <p>
              <b>Is this the same item?</b> It is matched to the {line.typeName} {line.sizeLabel} you bought, but now says{' '}
              {[type && type.id !== line.categoryId ? type.name : null, line.sizeId && tagSize !== line.sizeId ? (tag.custom ? `tag ${tag.text || '(custom)'}` : `size ${(sizes.find((z) => z.id === tagSize) ? sizeName(sizes.find((z) => z.id === tagSize)!) : null) ?? labels.find((l) => l.id === tag.tagId)?.label ?? 'another size'}`) : null].filter(Boolean).join(', ')}.
            </p>
            <div className="flex flex-wrap gap-3">
              <button type="button" className="font-medium underline" onClick={() => setSameOk(diffKey)}>Yes, it is that piece</button>
              <button type="button" className="font-medium underline" onClick={() => onMeta({ match: '', qty: meta.qty })}>No, it is something else</button>
            </div>
          </div>
        )}
      </FormCard>
      <FormCard title="How it looks">
        <ColorPills name={`color_${pos}`} value={color} hints={row.hints} onChange={(v) => { picked.current = true; setColor(v); }}
          note={!picked.current && row.color && color === row.color ? 'from the photo' : undefined} />
      </FormCard>
      <MoreCard summary={`Quantity ${meta.qty || 1} · tags, gender and status`}>
        <label className={`${labelCls} w-28`}>Quantity
          <input className={inputCls} type="number" name={`qty_${pos}`} min={1} max={999} value={meta.qty || ''}
            onChange={(e) => onMeta({ match: meta.match, qty: Math.max(0, Math.min(999, Math.round(Number(e.target.value) || 0))) })} />
        </label>
        <TagInput name={`tags_${pos}`} suggestions={tagNames} defaultTags={seed?.tags} className={labelCls}
          hint="Tags for every item (on the first screen) are added too." />
        {/* Blank follows the choice for every item on the first screen; anything picked here wins for this item. */}
        <ChoicePills name={`gender_${pos}`} label="Gender" options={[['', 'Same as every item'], ['none', 'Not set'], ...GENDERS]} />
        <ChoicePills name={`status_${pos}`} label="Status" options={[['', 'Same as every item'], ...STATUSES]} />
      </MoreCard>
      <div>
        <button type="button" className="tap text-sm text-bad underline" onClick={onRemove}>Remove this item</button>
      </div>
    </fieldset>
  );
}

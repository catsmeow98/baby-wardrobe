'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { BoardPiece } from '@/components/outfit-board';
import { GroupBySelect, GroupedGrid, useGroupBy, type GroupKeys } from '@/components/grouped-grid';
import { btnCls, btnGhostCls, inputCls } from '@/components/ui';
import { applySort, undoSort } from '@/app/(app)/sort-actions';
import type { SortChoice, SortPiece, SortPrompt, SortQuestion, SortUndo } from '@/lib/sort-types';

export const DONE_LABEL: Record<SortChoice, string> = { store: 'Stored', active: 'In use', donated: 'Donated', sold: 'Sold', later: 'Remind me later', keep: 'Kept stored' };

interface Step {
  q: SortQuestion;
  choice: SortChoice;
  /** Apply to every piece, skipping the picking step. */
  all?: boolean;
  /** The tag for this batch when stored ('' = no tag); undefined until asked. */
  tag?: string;
}
const PIECE_KEYS: GroupKeys<SortPiece> = {
  id: (p) => p.item.id,
  size: (p) => (p.sizeOrder !== null && p.sizeOrder !== undefined && p.sizeLabel ? { order: p.sizeOrder, label: p.sizeLabel } : null),
  type: (p) => p.groupName ?? p.item.typeName,
  who: (p) => p.who ?? '',
  tags: (p) => p.tags,
};

/**
 * A tag for a stored batch, from the sizes of the pieces actually in it (not the whole question): "0-3M · stored",
 * "0-3M, 3-6M · for Georgie", or "0-3M–6-9M · stored" for a wider spread. The part after " · " comes from the question.
 */
function suggestTag(pieces: readonly SortPiece[], questionTag?: string): string {
  const tail = questionTag?.includes(' · ') ? questionTag.slice(questionTag.indexOf(' · ') + 3) : 'stored';
  const sizes = [...new Map(pieces.filter((p) => p.sizeLabel && p.sizeOrder != null).map((p) => [p.sizeOrder!, p.sizeLabel!])).entries()].sort((a, b) => a[0] - b[0]).map(([, l]) => l);
  const head = sizes.length === 0 ? '' : sizes.length <= 2 ? sizes.join(', ') : `${sizes[0]}–${sizes[sizes.length - 1]}`;
  return head ? `${head} · ${tail}` : tail;
}

type Screen = { at: 'q'; i: number } | { at: 'pick'; i: number } | { at: 'storeTag'; i: number } | { at: 'tag' } | { at: 'done' };

export const Tick = ({ on }: { on: boolean }) => (
  <span aria-hidden="true" className={`flex size-[22px] shrink-0 items-center justify-center rounded-md text-sm font-extrabold ${on ? 'bg-accent text-accent-ink' : 'border-2 border-line'}`}>{on ? '✓' : ''}</span>
);

export function PieceRow({ p, on, onToggle }: { p: SortPiece; on?: boolean; onToggle?: () => void }) {
  const body = (
    <>
      {onToggle && <Tick on={Boolean(on)} />}
      <span className="size-11 shrink-0 rounded-lg bg-bg p-1"><BoardPiece item={p.item} plain /></span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="truncate text-sm">{p.item.name}</b>
        <span className="flex flex-wrap items-center gap-1 text-xs text-muted">
          {[p.item.typeName, p.item.sizeText].filter(Boolean).join(' · ')}
          {p.note && <span className="rounded-full bg-accent-soft px-2 py-px text-[11px] text-accent">{p.note}</span>}
          {p.tags.map((t) => <span key={t} className="rounded-full bg-line px-2 py-px text-[11px] text-ink">{t}</span>)}
        </span>
      </span>
    </>
  );
  return onToggle ? (
    <button type="button" role="checkbox" aria-checked={on} onClick={onToggle} className="flex w-full items-center gap-2.5 border-t border-line py-2 text-left">{body}</button>
  ) : <div className="flex items-center gap-2.5 border-t border-line py-2">{body}</div>;
}

/**
 * The sorting steps (inside Closet cleanup): one question per group of pieces ("4 pieces will fit Georgie in March"), each answer can be split piece
 * by piece (unticked pieces get their own question next), then a tag for what is stored (or tags to take off what comes out),
 * then a summary with Undo.
 */
export function SortFlow({ prompt, tags, onExit, onDone }: { prompt: SortPrompt; tags: string[]; onExit: () => void; onDone: () => void }) {
  const router = useRouter();
  const [steps, setSteps] = useState<Step[]>(() => prompt.questions.map((q) => ({ q, choice: q.initial })));
  const [screen, setScreen] = useState<Screen>({ at: 'q', i: 0 });
  // Each step back restores the screen as it was, with the questions and ticks it had (a split undone, picks kept).
  const [history, setHistory] = useState<{ screen: Screen; steps: Step[]; off: Set<string> }[]>([]);
  // Pieces unticked on the question showing: they get their own question next.
  const [off, setOff] = useState<Set<string>>(new Set());
  // The tag being typed for the batch on screen, and whether it is left untagged.
  const [storeTag, setStoreTag] = useState('');
  const [noTag, setNoTag] = useState(false);
  const [addTag, setAddTag] = useState('');
  const [removeTags, setRemoveTags] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [undo, setUndo] = useState<SortUndo>();

  const final = useMemo(() => steps.flatMap((s) => s.q.pieces.map((p) => ({ p, choice: s.choice, tag: s.choice === 'store' ? s.tag ?? '' : undefined }))), [steps]);
  const out = final.filter((x) => x.choice === 'active');
  const outTags = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of out) for (const t of x.p.tags) m.set(t, (m.get(t) ?? 0) + 1);
    return [...m.entries()];
  }, [out]);
  // Stored batches are tagged right after they are picked; unpacking asks about tags once, at the end.
  const needsTag = prompt.kind === 'unpack' && out.length > 0;
  const total = steps.length + (needsTag ? 1 : 0);
  const stepNo = screen.at === 'q' || screen.at === 'pick' || screen.at === 'storeTag' ? screen.i + 1 : total;
  const [q, setQ] = useState('');
  const [groupBy, setGroupBy] = useGroupBy('sort-pick', 'size');

  const go = (s: Screen) => { setHistory((h) => [...h, { screen, steps, off }]); setError(undefined); setOff(new Set()); setQ(''); setScreen(s); };
  const back = () => {
    const last = history.at(-1);
    setHistory((h) => h.slice(0, -1));
    setError(undefined);
    if (last) { setSteps(last.steps); setOff(last.off); setScreen(last.screen); } else setScreen({ at: 'q', i: 0 });
  };
  const nextFrom = (i: number) => (i + 1 < steps.length ? go({ at: 'q', i: i + 1 }) : needsTag ? go({ at: 'tag' }) : save());
  // A stored batch asks for its tag before moving on, so the next batch can go in a different box.
  const batchDone = (i: number) => {
    if (steps[i].choice === 'store') {
      const st = steps[i];
      setStoreTag(st.tag ?? suggestTag(st.q.pieces, st.q.tag));
      setNoTag(st.tag === '');
      go({ at: 'storeTag', i });
    } else nextFrom(i);
  };
  const tagged = (i: number) => {
    const t = noTag ? '' : storeTag.trim();
    setSteps((ss) => ss.map((x, k) => (k === i ? { ...x, tag: t } : x)));
    if (i + 1 < steps.length) go({ at: 'q', i: i + 1 }); else if (needsTag) go({ at: 'tag' }); else save(steps.map((x, k) => (k === i ? { ...x, tag: t } : x)));
  };
  const choose = (i: number, choice: SortChoice) => setSteps((ss) => ss.map((s, k) => (k === i ? { ...s, choice } : s)));

  // Step 1 answers what to do; step 2 picks which pieces (a group of one, Remind me later and pieces already picked in
  // Anything else skip picking).
  const canPick = (st: Step) => st.q.pieces.length > 1 && st.choice !== 'later' && prompt.key !== 'pick';
  const picks = (st: Step) => canPick(st) && !st.all;
  const answered = (i: number) => (picks(steps[i]) ? go({ at: 'pick', i }) : batchDone(i));
  const setAll = (i: number, all: boolean) => setSteps((ss) => ss.map((x, k) => (k === i ? { ...x, all } : x)));
  // Next after picking: unticked pieces leave this answer and get their own question right after it.
  function picked(i: number) {
    const s = steps[i];
    const keep = s.q.pieces.filter((p) => !off.has(p.item.id));
    const rest = s.q.pieces.filter((p) => off.has(p.item.id));
    if (!keep.length) { setError('Tick at least one piece, or go back and choose a different answer.'); return; }
    if (!rest.length) { batchDone(i); return; }
    const other = s.q.options.find((o) => o.value !== s.choice)?.value ?? s.choice;
    const restStep: Step = { q: { ...s.q, id: `${s.q.id}:rest${i}`, title: `${rest.length} other piece${rest.length === 1 ? '' : 's'}`, pieces: rest }, choice: other };
    setSteps((ss) => [...ss.slice(0, i), { ...s, q: { ...s.q, pieces: keep } }, restStep, ...ss.slice(i + 1)]);
    if (s.choice === 'store') { setStoreTag(s.tag ?? suggestTag(keep, s.q.tag)); setNoTag(s.tag === ''); go({ at: 'storeTag', i }); }
    else go({ at: 'q', i: i + 1 });
  }

  async function save(use: Step[] = steps) {
    setBusy(true);
    setError(undefined);
    try {
      const res = await applySort({
        kind: prompt.kind,
        decisions: use.flatMap((st) => st.q.pieces.map((p) => ({ id: p.item.id, choice: st.choice, tag: st.choice === 'store' && st.tag ? st.tag : undefined }))),
        addTag: prompt.kind === 'unpack' ? addTag : undefined,
        removeTags: prompt.kind === 'unpack' ? removeTags : [],
      });
      if ('error' in res) setError(res.error);
      else { setUndo(res.undo); setHistory([]); setScreen({ at: 'done' }); }
    } catch {
      setError('Could not reach the server. Try again.');
    }
    setBusy(false);
  }
  async function doUndo() {
    if (!undo) return;
    setBusy(true);
    try {
      const e = await undoSort(undo);
      if (e) { setError(e); setBusy(false); return; }
    } catch {
      setError('Could not reach the server. Try again.');
      setBusy(false);
      return;
    }
    router.refresh();
    onDone();
  }
  const finish = () => { router.refresh(); onDone(); };

  const bar = (left: ReactNode, right: ReactNode) => (
    <div className="mt-auto flex shrink-0 gap-2 border-t border-line pt-3 pb-[calc(0.75rem+var(--safe-bottom))]">
      {left}{right}
    </div>
  );
  const backBtn = <button type="button" className={btnGhostCls} onClick={history.length > 0 ? back : onExit}>Back</button>;
  const err = error && <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>;

  let content: ReactNode;
  if (screen.at === 'q') {
    const s = steps[screen.i];
    const more = s.q.pieces.length - 8;
    content = (
      <>
        <div data-sheet-scroll className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          {screen.i === 0 && <p className="text-xs text-muted">{prompt.intro}</p>}
          <h2 className="text-lg font-extrabold">{s.q.title}</h2>
          <div className="flex gap-1.5">
            {s.q.pieces.slice(0, more > 0 ? 7 : 8).map((p) => <span key={p.item.id} className="size-10 shrink-0 rounded-lg bg-bg p-1"><BoardPiece item={p.item} plain /></span>)}
            {more > 0 && <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-bg text-xs font-bold text-muted">+{more + 1}</span>}
          </div>
          <p className="text-sm">What would you like to do with {s.q.pieces.length === 1 ? 'it' : 'them'}?</p>
          <div role="radiogroup" aria-label={s.q.title} className="flex flex-col gap-2">
            {s.q.options.map((o) => {
              const on = s.choice === o.value;
              return (
                <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => choose(screen.i, o.value)}
                  className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left ${on ? 'border-2 border-accent bg-accent-soft' : 'border border-line bg-surface'}`}>
                  <span aria-hidden="true" className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-accent' : 'border-line'}`}>{on && <span className="size-2.5 rounded-full bg-accent" />}</span>
                  <span className="flex flex-col"><b className="text-[15px]">{o.label}</b>{o.sub && <span className="text-xs text-muted">{o.sub}</span>}</span>
                </button>
              );
            })}
          </div>
          {canPick(s) && (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-bold">Which pieces?</span>
              <div role="radiogroup" aria-label="Which pieces" className="grid grid-cols-2 gap-1 rounded-full border border-line bg-surface p-1">
                {[[false, 'Select pieces'], [true, `All ${s.q.pieces.length}`]].map(([all, l]) => {
                  const sel = Boolean(s.all) === all;
                  return (
                    <button key={String(all)} type="button" role="radio" aria-checked={sel} onClick={() => setAll(screen.i, all as boolean)}
                      className={`h-9 rounded-full text-sm font-bold ${sel ? 'bg-accent text-accent-ink' : 'text-ink'}`}>{l as string}</button>
                  );
                })}
              </div>
            </div>
          )}
          {err}
        </div>
        {bar(backBtn, <button type="button" className={`${btnCls} flex-1`} disabled={busy} onClick={() => answered(screen.i)}>{busy ? 'Saving…' : picks(s) ? 'Pick pieces' : screen.i + 1 < steps.length || needsTag || s.choice === 'store' ? 'Next' : 'Save'}</button>)}
      </>
    );
  } else if (screen.at === 'pick') {
    const s = steps[screen.i];
    const label = s.q.options.find((o) => o.value === s.choice)?.label ?? '';
    const needle = q.trim().toLowerCase();
    const shown = s.q.pieces.filter((p) => !needle || p.item.name.toLowerCase().includes(needle) || p.item.typeName.toLowerCase().includes(needle) || p.tags.some((t) => t.toLowerCase().includes(needle)));
    const toggle = (id: string) => setOff((x) => { const n = new Set(x); if (n.has(id)) n.delete(id); else n.add(id); return n; });
    const on = s.q.pieces.length - off.size;
    content = (
      <>
        <div className="flex shrink-0 flex-col gap-0.5 rounded-xl border border-accent bg-accent-soft px-3.5 py-2.5">
          <span className="text-xs text-muted">Picking pieces to</span>
          <b className="text-[15px] text-accent">{label}</b>
          <span className="text-xs text-muted">{s.q.title}</span>
        </div>
        {s.q.pieces.length > 9 && <input className={`${inputCls} shrink-0`} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search these pieces" aria-label="Search these pieces" />}
        <div className="flex shrink-0 items-center justify-between gap-2 text-sm">
          <GroupBySelect value={groupBy} onChange={setGroupBy} />
          <b className="ml-auto">{on} of {s.q.pieces.length}</b>
          <span className="flex gap-3 font-bold text-accent">
            <button type="button" onClick={() => setOff(new Set())}>All</button>
            <button type="button" onClick={() => setOff(new Set(s.q.pieces.map((p) => p.item.id)))}>None</button>
          </span>
        </div>
        <div data-sheet-scroll className="min-h-0 flex-1 overflow-y-auto">
          <GroupedGrid items={shown} by={groupBy} keys={PIECE_KEYS} isOn={(id) => !off.has(id)}
            setMany={(ids, sel) => setOff((x) => { const n = new Set(x); ids.forEach((id) => (sel ? n.delete(id) : n.add(id))); return n; })}
            card={(p) => {
              const sel = !off.has(p.item.id);
              return (
                <button type="button" role="checkbox" aria-checked={sel} onClick={() => toggle(p.item.id)}
                    className={`flex h-full w-full flex-col gap-1 rounded-xl p-1.5 text-left text-xs ${sel ? 'border-2 border-accent bg-accent-soft' : 'border border-line bg-surface'}`}>
                    <span className="relative block aspect-square rounded-lg bg-bg p-1.5">
                      <BoardPiece item={p.item} plain />
                      <span className="absolute right-1 top-1 rounded-md bg-surface"><Tick on={sel} /></span>
                    </span>
                    <span className="line-clamp-2 min-h-[2lh] font-bold leading-tight [overflow-wrap:anywhere]">{p.item.name}</span>
                    <span className="mt-auto flex flex-wrap gap-1 text-[10px] text-muted">
                      {p.item.sizeText && <span>{p.item.sizeText}</span>}
                      {p.note && <span className="rounded-full bg-bg px-1.5 text-accent">{p.note}</span>}
                      {p.tags.slice(0, 2).map((t) => <span key={t} className="rounded-full bg-bg px-1.5">{t}</span>)}
                    </span>
                  </button>
              );
            }} />
          {off.size > 0 && on > 0 && <p className="mt-3 rounded-xl border border-dashed border-line px-3 py-2 text-xs text-muted">The {off.size} unpicked piece{off.size === 1 ? '' : 's'} get{off.size === 1 ? 's' : ''} {off.size === 1 ? 'its' : 'their'} own question next.</p>}
          {err}
        </div>
        {bar(backBtn, <button type="button" className={`${btnCls} flex-1`} disabled={busy || on === 0} onClick={() => picked(screen.i)}>{on === 0 ? 'Pick at least one' : `${label} · ${on}`}</button>)}
      </>
    );
  } else if (screen.at === 'storeTag') {
    const batch = steps[screen.i];
    // Tags typed for earlier batches come first, then the account's own.
    const mine = [...new Set([...steps.map((x) => x.tag).filter((t): t is string => Boolean(t)), ...tags])];
    content = (
      <>
        <div data-sheet-scroll className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          <h2 className="text-lg font-extrabold">Tag these {batch.q.pieces.length} piece{batch.q.pieces.length === 1 ? '' : 's'}?</h2>
          <p className="text-sm text-muted">Name the box or bin these go in. You can store more pieces next with a different tag.</p>
          <label className="flex flex-col gap-1 text-sm font-bold">Tag
            <input className={inputCls} value={storeTag} maxLength={30} disabled={noTag} onChange={(e) => setStoreTag(e.target.value)} placeholder="e.g. 6-9M · attic tub" />
            <span className="text-xs font-normal text-muted">Suggested from the sizes. Add where they’re going, like “attic tub”.</span>
          </label>
          {mine.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-bold">Or pick one of yours</span>
              <div className="flex flex-wrap gap-1.5">
                {mine.slice(0, 12).map((t) => (
                  <button key={t} type="button" onClick={() => { setStoreTag(t); setNoTag(false); }}
                    className={`rounded-full px-3 py-1 text-xs ${storeTag === t && !noTag ? 'bg-accent text-accent-ink' : 'bg-line text-ink'}`}>{t}</button>
                ))}
              </div>
            </div>
          )}
          <button type="button" role="checkbox" aria-checked={noTag} onClick={() => setNoTag((x) => !x)} className="flex min-h-11 items-center gap-2.5 text-sm"><Tick on={noTag} />No tag</button>
          <div>{batch.q.pieces.map((p) => <PieceRow key={p.item.id} p={p} />)}</div>
          {err}
        </div>
        {bar(backBtn, <button type="button" className={`${btnCls} flex-1`} disabled={busy || (!noTag && !storeTag.trim())} onClick={() => tagged(screen.i)}>{busy ? 'Saving…' : screen.i + 1 < steps.length || needsTag ? 'Next' : 'Save'}</button>)}
      </>
    );
  } else if (screen.at === 'tag') {
    content = (
      <>
        <div data-sheet-scroll className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          <h2 className="text-lg font-extrabold">Taking out {out.length} piece{out.length === 1 ? '' : 's'}</h2>
          <div>{out.map((x) => <PieceRow key={x.p.item.id} p={x.p} />)}</div>
          {outTags.length > 0 && (
            <div className="flex flex-col">
              <span className="text-sm font-bold">Remove tags from these?</span>
              <span className="text-xs text-muted">Tags stay unless you tick them.</span>
              {outTags.map(([t, n]) => {
                const on = removeTags.includes(t);
                return (
                  <button key={t} type="button" role="checkbox" aria-checked={on} onClick={() => setRemoveTags((x) => (on ? x.filter((y) => y !== t) : [...x, t]))}
                    className="flex min-h-11 items-center gap-2.5 text-left text-sm"><Tick on={on} />{t}<span className="text-xs text-muted">· on {n}</span></button>
                );
              })}
            </div>
          )}
          <label className="flex flex-col gap-1 text-sm font-bold">Add a tag <span className="font-normal text-muted">· optional</span>
            <input className={inputCls} value={addTag} maxLength={30} onChange={(e) => setAddTag(e.target.value)} placeholder="e.g. Dresser" />
          </label>
          {err}
        </div>
        {bar(backBtn, <button type="button" className={`${btnCls} flex-1`} disabled={busy} onClick={() => save()}>{busy ? 'Saving…' : `Take out ${out.length}`}</button>)}
      </>
    );
  } else {
    const counts = new Map<SortChoice, number>();
    for (const x of final) counts.set(x.choice, (counts.get(x.choice) ?? 0) + 1);
    content = (
      <>
        <div className="flex flex-col items-center gap-1 py-2 text-center">
          <span aria-hidden="true" className="text-3xl text-accent">✓</span>
          <h2 className="text-lg font-extrabold">All sorted</h2>
        </div>
        <div className="rounded-xl border border-line bg-surface px-3.5">
          {[...counts.entries()].map(([c, n]) => (
            <div key={c} className="flex justify-between gap-3 border-t border-line py-2.5 text-sm first:border-t-0">
              <span>{c === 'active' && (prompt.kind === 'unpack' || prompt.key === 'pick') ? 'Unpacked' : c === 'active' ? 'Kept in use' : DONE_LABEL[c]}</span>
              <b className="text-right">{n}{c === 'store' ? (() => { const t = [...new Set(final.filter((x) => x.choice === 'store' && x.tag).map((x) => `“${x.tag}”`))]; return t.length ? ` · ${t.join(', ')}` : ''; })() : ''}</b>
            </div>
          ))}
        </div>
        {(counts.has('donated') || counts.has('sold')) && <p className="text-xs text-muted">Donated and sold pieces stay in the closet history: Status filter → Donated or Sold.</p>}
        {err}
        {bar(<button type="button" className={btnGhostCls} disabled={busy} onClick={doUndo}>{busy ? 'Undoing…' : 'Undo'}</button>, <button type="button" className={`${btnCls} flex-1`} onClick={finish}>Done</button>)}
      </>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {screen.at !== 'done' && total > 1 && (
        <div className="flex shrink-0 gap-1" aria-label={`Step ${stepNo} of ${total}`}>
          {Array.from({ length: total }, (_, k) => <span key={k} className={`h-1 flex-1 rounded-full ${k < stepNo ? 'bg-accent' : 'bg-line'}`} />)}
        </div>
      )}
      {content}
    </div>
  );
}

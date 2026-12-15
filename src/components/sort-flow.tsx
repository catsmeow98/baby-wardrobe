'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Sheet } from '@/components/sheet';
import { BoardPiece } from '@/components/outfit-board';
import { btnCls, btnGhostCls, inputCls } from '@/components/ui';
import { applySort, snoozePieces, undoSort } from '@/app/(app)/sort-actions';
import type { SortChoice, SortPiece, SortPrompt, SortQuestion, SortUndo } from '@/lib/sort-types';

const DONE_LABEL: Record<SortChoice, string> = { store: 'Stored', active: 'In use', donated: 'Donated', sold: 'Sold', later: 'Remind me later', keep: 'Kept stored' };

/** Remind me later for a whole prompt: every piece in it, for 7 days. */
function useRemind(prompt: SortPrompt) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const remind = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const e = await snoozePieces(prompt.questions.flatMap((q) => q.pieces.map((p) => p.item.id)), prompt.kind);
      if (e) setError(e); else router.refresh();
    } catch {
      setError('Could not reach the server. Try again.');
    }
    setBusy(false);
  };
  return { busy, error, remind };
}

/** A To do row on Home: Sort (or Take out) opens the panel; Remind me later hides it for 7 days. */
export function SortTodo({ prompt, tags, icon }: { prompt: SortPrompt; tags: string[]; icon: ReactNode }) {
  const [open, setOpen] = useState(false);
  const r = useRemind(prompt);
  return (
    <li className="flex min-h-14 items-center gap-3 border-t border-line py-2 first:border-t-0">
      <span aria-hidden="true" className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${prompt.kind === 'unpack' ? 'bg-hi/40 text-hi-ink' : 'bg-accent-soft text-accent'}`}>{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="text-sm">{prompt.rowTitle}</b>
        <span className="text-xs text-muted">{prompt.rowNote}</span>
        {r.error && <span role="alert" className="text-xs text-bad">{r.error}</span>}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <button type="button" className="text-sm font-semibold text-accent" onClick={() => setOpen(true)}>{prompt.kind === 'unpack' ? 'Take out' : 'Sort'}</button>
        <button type="button" className="text-xs text-muted underline" disabled={r.busy} onClick={r.remind}>{r.busy ? 'Saving…' : 'Remind me later'}</button>
      </span>
      {open && <SortSheet prompt={prompt} tags={tags} onClose={() => setOpen(false)} />}
    </li>
  );
}

/** The same prompt as a compact card (Settings → Children). */
export function SortCard({ prompt, tags }: { prompt: SortPrompt; tags: string[] }) {
  const [open, setOpen] = useState(false);
  const r = useRemind(prompt);
  return (
    <section role="status" className="flex items-center gap-3 rounded-xl border border-accent bg-accent-soft px-3.5 py-3">
      <span aria-hidden="true" className="text-xl">📦</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="text-sm">{prompt.rowTitle}</b>
        <span className="text-xs text-muted">{prompt.intro}</span>
        {r.error && <span role="alert" className="text-xs text-bad">{r.error}</span>}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <button type="button" className="rounded-lg bg-accent px-3 py-1.5 text-sm font-bold text-accent-ink" onClick={() => setOpen(true)}>{prompt.kind === 'unpack' ? 'Take out' : 'Sort them'}</button>
        <button type="button" className="text-xs text-muted underline" disabled={r.busy} onClick={r.remind}>{r.busy ? 'Saving…' : 'Remind me later'}</button>
      </span>
      {open && <SortSheet prompt={prompt} tags={tags} onClose={() => setOpen(false)} />}
    </section>
  );
}

interface Step { q: SortQuestion; choice: SortChoice }
type Screen = { at: 'q'; i: number } | { at: 'pick'; i: number } | { at: 'tag' } | { at: 'done' };

const Tick = ({ on }: { on: boolean }) => (
  <span aria-hidden="true" className={`flex size-[22px] shrink-0 items-center justify-center rounded-md text-sm font-extrabold ${on ? 'bg-accent text-accent-ink' : 'border-2 border-line'}`}>{on ? '✓' : ''}</span>
);

function PieceRow({ p, on, onToggle }: { p: SortPiece; on?: boolean; onToggle?: () => void }) {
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
 * The sorting panel: one question per group of pieces ("4 pieces will fit Georgie in March"), each answer can be split piece
 * by piece (unticked pieces get their own question next), then a tag for what is stored (or tags to take off what comes out),
 * then a summary with Undo.
 */
export function SortSheet({ prompt, tags, onClose }: { prompt: SortPrompt; tags: string[]; onClose: () => void }) {
  const router = useRouter();
  const [steps, setSteps] = useState<Step[]>(() => prompt.questions.map((q) => ({ q, choice: q.initial })));
  const [screen, setScreen] = useState<Screen>({ at: 'q', i: 0 });
  const [history, setHistory] = useState<Screen[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [storeTag, setStoreTag] = useState(prompt.questions.find((q) => q.tag)?.tag ?? '');
  const [noTag, setNoTag] = useState(false);
  const [addTag, setAddTag] = useState('');
  const [removeTags, setRemoveTags] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [undo, setUndo] = useState<SortUndo>();

  const final = useMemo(() => steps.flatMap((s) => s.q.pieces.map((p) => ({ p, choice: s.choice }))), [steps]);
  const stored = final.filter((x) => x.choice === 'store');
  const out = final.filter((x) => x.choice === 'active');
  const outTags = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of out) for (const t of x.p.tags) m.set(t, (m.get(t) ?? 0) + 1);
    return [...m.entries()];
  }, [out]);
  const needsTag = prompt.kind === 'sort' ? stored.length > 0 : out.length > 0;
  const total = steps.length + (needsTag ? 1 : 0);
  const stepNo = screen.at === 'q' || screen.at === 'pick' ? screen.i + 1 : total;

  const go = (s: Screen) => { setHistory((h) => [...h, screen]); setError(undefined); setScreen(s); };
  const back = () => { setHistory((h) => h.slice(0, -1)); setError(undefined); setScreen(history.at(-1) ?? { at: 'q', i: 0 }); };
  const nextFrom = (i: number) => (i + 1 < steps.length ? go({ at: 'q', i: i + 1 }) : needsTag ? go({ at: 'tag' }) : save());
  const choose = (i: number, choice: SortChoice) => setSteps((ss) => ss.map((s, k) => (k === i ? { ...s, choice } : s)));

  function openPick(i: number) {
    setPicked(new Set(steps[i].q.pieces.map((p) => p.item.id)));
    go({ at: 'pick', i });
  }
  // Unticked pieces leave this answer and get their own question right after it.
  function donePick(i: number) {
    const s = steps[i];
    const keep = s.q.pieces.filter((p) => picked.has(p.item.id));
    const rest = s.q.pieces.filter((p) => !picked.has(p.item.id));
    if (!keep.length) { setError('Tick at least one piece, or go back and choose a different answer.'); return; }
    if (!rest.length) { nextFrom(i); return; }
    const other = s.q.options.find((o) => o.value !== s.choice)?.value ?? s.choice;
    const restStep: Step = { q: { ...s.q, id: `${s.q.id}:rest${i}`, title: `${rest.length} other piece${rest.length === 1 ? '' : 's'}: what would you like to do?`, pieces: rest }, choice: other };
    setSteps((ss) => [...ss.slice(0, i), { ...s, q: { ...s.q, pieces: keep } }, restStep, ...ss.slice(i + 1)]);
    setHistory((h) => [...h, screen]);
    setScreen({ at: 'q', i: i + 1 });
  }

  async function save() {
    setBusy(true);
    setError(undefined);
    try {
      const res = await applySort({
        kind: prompt.kind,
        decisions: final.map((x) => ({ id: x.p.item.id, choice: x.choice })),
        storeTag: prompt.kind === 'sort' && !noTag ? storeTag : undefined,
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
    onClose();
  }
  const finish = () => { router.refresh(); onClose(); };

  const bar = (left: ReactNode, right: ReactNode) => (
    <div className="mt-auto flex shrink-0 gap-2 border-t border-line pt-3 pb-[calc(0.75rem+var(--safe-bottom))]">
      {left}{right}
    </div>
  );
  const backBtn = history.length > 0 ? <button type="button" className={btnGhostCls} onClick={back}>Back</button> : null;
  const err = error && <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>;

  let content: ReactNode;
  if (screen.at === 'q') {
    const s = steps[screen.i];
    content = (
      <>
        <div data-sheet-scroll className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          {screen.i === 0 && <p className="text-xs text-muted">{prompt.intro}</p>}
          <h2 className="text-lg font-extrabold">{s.q.title}</h2>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {s.q.pieces.map((p) => <span key={p.item.id} className="size-12 shrink-0 rounded-lg bg-bg p-1"><BoardPiece item={p.item} plain /></span>)}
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
          {s.q.pieces.length > 1 && s.choice !== 'later' && <button type="button" className="self-start text-sm font-bold text-accent" onClick={() => openPick(screen.i)}>Choose pieces one by one ›</button>}
          {err}
        </div>
        {bar(backBtn, <button type="button" className={`${btnCls} flex-1`} disabled={busy} onClick={() => nextFrom(screen.i)}>{busy ? 'Saving…' : screen.i + 1 < steps.length || needsTag ? 'Next' : 'Save'}</button>)}
      </>
    );
  } else if (screen.at === 'pick') {
    const s = steps[screen.i];
    const label = s.q.options.find((o) => o.value === s.choice)?.label ?? '';
    content = (
      <>
        <div data-sheet-scroll className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
          <h2 className="text-lg font-extrabold">{label}: which pieces?</h2>
          <div className="flex items-baseline justify-between text-sm">
            <b>{picked.size} of {s.q.pieces.length}</b>
            <span className="flex gap-3 font-bold text-accent">
              <button type="button" onClick={() => setPicked(new Set(s.q.pieces.map((p) => p.item.id)))}>All</button>
              <button type="button" onClick={() => setPicked(new Set())}>None</button>
            </span>
          </div>
          <div>{s.q.pieces.map((p) => <PieceRow key={p.item.id} p={p} on={picked.has(p.item.id)} onToggle={() => setPicked((x) => { const n = new Set(x); if (n.has(p.item.id)) n.delete(p.item.id); else n.add(p.item.id); return n; })} />)}</div>
          {picked.size < s.q.pieces.length && picked.size > 0 && <p className="rounded-xl border border-dashed border-line px-3 py-2 text-xs text-muted">The {s.q.pieces.length - picked.size} unticked piece{s.q.pieces.length - picked.size === 1 ? '' : 's'} get{s.q.pieces.length - picked.size === 1 ? 's' : ''} their own question next.</p>}
          {err}
        </div>
        {bar(backBtn, <button type="button" className={`${btnCls} flex-1`} onClick={() => donePick(screen.i)}>Next</button>)}
      </>
    );
  } else if (screen.at === 'tag') {
    content = prompt.kind === 'sort' ? (
      <>
        <div data-sheet-scroll className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          <h2 className="text-lg font-extrabold">Tag the {stored.length} stored piece{stored.length === 1 ? '' : 's'}?</h2>
          <p className="text-sm text-muted">So you can find them later with the closet’s Tag filter.</p>
          <label className="flex flex-col gap-1 text-sm font-bold">Tag
            <input className={inputCls} value={storeTag} maxLength={30} disabled={noTag} onChange={(e) => setStoreTag(e.target.value)} placeholder="e.g. 6-9M · attic tub" />
            <span className="text-xs font-normal text-muted">Suggested from the sizes. Add where they’re going, like “attic tub”.</span>
          </label>
          {tags.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-bold">Or pick one of yours</span>
              <div className="flex flex-wrap gap-1.5">
                {tags.slice(0, 10).map((t) => (
                  <button key={t} type="button" onClick={() => { setStoreTag(t); setNoTag(false); }}
                    className={`rounded-full px-3 py-1 text-xs ${storeTag === t && !noTag ? 'bg-accent text-accent-ink' : 'bg-line text-ink'}`}>{t}</button>
                ))}
              </div>
            </div>
          )}
          <button type="button" role="checkbox" aria-checked={noTag} onClick={() => setNoTag((x) => !x)} className="flex min-h-11 items-center gap-2.5 text-sm"><Tick on={noTag} />No tag</button>
          <div>{stored.map((x) => <PieceRow key={x.p.item.id} p={x.p} />)}</div>
          {err}
        </div>
        {bar(backBtn, <button type="button" className={`${btnCls} flex-1`} disabled={busy || (!noTag && !storeTag.trim())} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>)}
      </>
    ) : (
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
        {bar(backBtn, <button type="button" className={`${btnCls} flex-1`} disabled={busy} onClick={save}>{busy ? 'Saving…' : `Take out ${out.length}`}</button>)}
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
              <span>{c === 'active' && prompt.kind === 'unpack' ? 'Taken out' : c === 'active' ? 'Kept in use' : DONE_LABEL[c]}</span>
              <b className="text-right">{n}{c === 'store' && !noTag && storeTag.trim() ? ` · tagged “${storeTag.trim()}”` : ''}</b>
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
    <Sheet label={prompt.rowTitle} onClose={screen.at === 'done' ? finish : onClose} portal bare panelCls="h-[88dvh]">
      <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pt-1">
      {screen.at !== 'done' && total > 1 && (
        <div className="flex shrink-0 gap-1" aria-label={`Step ${stepNo} of ${total}`}>
          {Array.from({ length: total }, (_, k) => <span key={k} className={`h-1 flex-1 rounded-full ${k < stepNo ? 'bg-accent' : 'bg-line'}`} />)}
        </div>
      )}
      {content}
      </div>
    </Sheet>
  );
}

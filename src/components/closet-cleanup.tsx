'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Sheet } from '@/components/sheet';
import { BoardPiece } from '@/components/outfit-board';
import { ColorDot } from '@/components/color-dot';
import { Crown } from '@/components/premium';
import { btnCls, btnGhostCls, inputCls } from '@/components/ui';
import { SortFlow, Tick } from '@/components/sort-flow';
import { GroupBySelect, GroupedGrid, useGroupBy, type GroupKeys } from '@/components/grouped-grid';
import { COLORS, GENDERS, STATUSES } from '@/lib/db';
import { cleanupCount, loadCleanup, snoozePieces, type CleanupData } from '@/app/(app)/sort-actions';
import type { SortPrompt } from '@/lib/sort-types';
import type { PickItem } from '@/lib/outfit-data';

const count = (p: SortPrompt | null) => (p ? p.questions.reduce((t, q) => t + q.pieces.length, 0) : 0);

export const BoxIcon = ({ className = 'size-5' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z" /><path d="M3 7.5 12 12l9-4.5M12 12v9" />
  </svg>
);

/** The Closet's box: opens Closet cleanup any time; its number counts pieces waiting (not on Remind me later). */
export function CleanupButton() {
  const [open, setOpen] = useState(false);
  const [n, setN] = useState(0);
  const refresh = useCallback(() => { cleanupCount().then(setN).catch(() => setN(0)); }, []);
  useEffect(refresh, [refresh]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Closet cleanup${n ? `, ${n} piece${n === 1 ? '' : 's'} to sort` : ''}`}
        className="relative flex size-10 items-center justify-center rounded-full border border-line bg-surface text-accent">
        <BoxIcon />
        {n > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[11px] font-extrabold text-accent-ink">{n > 99 ? '99+' : n}</span>}
      </button>
      {open && <CleanupSheet onClose={() => { setOpen(false); refresh(); }} />}
    </>
  );
}

/** Remind me later for a whole reminder: every piece in it, for 7 days. */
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

/** A To do row on Home: Sort (or Take out) opens Closet cleanup; Remind me later hides the row for 7 days. */
export function SortTodo({ prompt, icon }: { prompt: SortPrompt; icon: ReactNode }) {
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
        <button type="button" className="tap text-xs text-muted underline" disabled={r.busy} onClick={r.remind}>{r.busy ? 'Saving…' : 'Remind me later'}</button>
      </span>
      {open && <CleanupSheet onClose={() => setOpen(false)} />}
    </li>
  );
}

/** A To do row that opens Closet cleanup (its sections hold Remind me later). */
export function CleanupOpener({ children, className }: { children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>{children}</button>
      {open && <CleanupSheet onClose={() => { setOpen(false); router.refresh(); }} />}
    </>
  );
}

/** The same reminder as a compact card (Settings → Children). */
export function SortCard({ prompt }: { prompt: SortPrompt }) {
  const [open, setOpen] = useState(false);
  const r = useRemind(prompt);
  return (
    <section role="status" className="flex items-center gap-3 rounded-xl border border-accent bg-accent-soft px-3.5 py-3">
      <span aria-hidden="true" className="text-accent"><BoxIcon className="size-6" /></span>
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="text-sm">{prompt.rowTitle}</b>
        <span className="text-xs text-muted">{prompt.intro}</span>
        {r.error && <span role="alert" className="text-xs text-bad">{r.error}</span>}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <button type="button" className="rounded-lg bg-accent px-3 py-1.5 text-sm font-bold text-accent-ink" onClick={() => setOpen(true)}>Sort them</button>
        <button type="button" className="tap text-xs text-muted underline" disabled={r.busy} onClick={r.remind}>{r.busy ? 'Saving…' : 'Remind me later'}</button>
      </span>
      {open && <CleanupSheet onClose={() => setOpen(false)} />}
    </section>
  );
}

type Screen = { at: 'overview' } | { at: 'flow'; prompt: SortPrompt } | { at: 'pick' };

/**
 * Closet cleanup: Manage outgrown items, Unpack from storage, and Anything else (pick any pieces to store, donate or
 * sell). Opened from the Closet's box and from the reminders on Home and Settings; pieces on Remind me later are included.
 */
export function CleanupSheet({ onClose }: { onClose: () => void }) {
  const [data, setData] = useState<CleanupData>();
  const [error, setError] = useState<string>();
  const [screen, setScreen] = useState<Screen>({ at: 'overview' });
  const [leaving, setLeaving] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    // The page behind doesn't scroll while this is open.
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  const load = useCallback(() => {
    setError(undefined);
    loadCleanup().then((d) => { if ('error' in d) setError(d.error); else setData(d); }).catch(() => setError('Could not reach the server. Try again.'));
  }, []);
  useEffect(load, [load]);
  const back = () => { setLeaving(false); setScreen({ at: 'overview' }); load(); };

  let body: ReactNode;
  if (!data) {
    body = error
      ? <div className="flex flex-col items-start gap-3"><p role="alert" className="text-sm text-bad">{error}</p><button type="button" className={btnGhostCls} onClick={load}>Try again</button></div>
      : <p className="text-sm text-muted">Loading…</p>;
  } else if (screen.at === 'flow') {
    body = <SortFlow key={screen.prompt.key} prompt={screen.prompt} tags={data.tags} onExit={() => setScreen({ at: 'overview' })} onDone={back} />;
  } else if (screen.at === 'pick') {
    body = <AnythingElse data={data} onCancel={() => setScreen({ at: 'overview' })} onNext={(prompt) => setScreen({ at: 'flow', prompt })} />;
  } else {
    const nOut = count(data.outgrown);
    const nUn = count(data.unpack);
    body = (
      <>
        <div data-sheet-scroll className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          <h2 className="font-display text-2xl font-bold">Closet cleanup</h2>
          <p className="text-sm text-muted">Sort what nobody wears, take out what fits again, and clear out anything else.</p>
          <Section icon="📦" tone="bg-accent-soft" title="Manage outgrown items" n={nOut} sub={data.outgrown?.rowNote ?? 'Nothing outgrown is still in use.'}
            action="Start" onStart={data.outgrown ? () => setScreen({ at: 'flow', prompt: data.outgrown! }) : undefined} />
          <Section icon="🧺" tone="bg-hi/40" title="Unpack from storage" n={nUn} sub={data.unpack?.rowNote ?? 'No stored pieces fit anyone yet.'}
            action="Start" onStart={data.unpack ? () => setScreen({ at: 'flow', prompt: data.unpack! }) : undefined} />
          <Section icon="🧹" tone="bg-line" title="Anything else" sub="Stained, unloved or never worn: pick any pieces to store, donate or sell."
            action="Pick" onStart={data.items.length ? () => setScreen({ at: 'pick' }) : undefined} />
          {data.premiumHint && (
            <p className="flex items-center gap-2 px-0.5 text-xs text-muted"><Crown /> <span>Have a younger child? <b className="text-accent">Premium</b> hands outgrown pieces down to them.</span></p>
          )}
        </div>
        <div className="mt-auto flex shrink-0 border-t border-line pt-3 pb-[calc(0.75rem+var(--safe-bottom))]">
          <button type="button" className={`${btnGhostCls} flex-1 justify-center`} onClick={onClose}>Done</button>
        </div>
      </>
    );
  }
  // Full screen, with no swipe to close: a sorting session is too easy to lose to a stray swipe. Close asks first while
  // a section is under way (nothing is saved until its last step).
  const close = () => (screen.at === 'overview' ? onClose() : setLeaving(true));
  if (!mounted) return null;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Closet cleanup" className="fixed inset-0 z-[60] flex flex-col bg-bg pt-[var(--safe-top)]">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-2.5">
        <b className="text-sm">Closet cleanup</b>
        <button type="button" onClick={close} className="flex size-9 items-center justify-center rounded-full border border-line bg-surface text-lg leading-none" aria-label="Close Closet cleanup">×</button>
      </div>
      {leaving && (
        <div role="alertdialog" aria-label="Stop sorting?" className="flex shrink-0 flex-col gap-2 border-b border-line bg-hi/30 px-4 py-3 text-sm">
          <b>Stop sorting?</b>
          <span className="text-muted">Nothing in this section is saved until its last step.</span>
          <span className="flex gap-2">
            <button type="button" className={btnGhostCls} onClick={() => setLeaving(false)}>Keep going</button>
            <button type="button" className="rounded-lg bg-bad-soft px-3 py-1.5 font-bold text-bad" onClick={onClose}>Stop</button>
          </span>
        </div>
      )}
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col gap-3 px-4 pt-3">{body}</div>
    </div>,
    document.body,
  );
}

function Section({ icon, tone, title, sub, n, action, onStart }: { icon: string; tone: string; title: string; sub: string; n?: number; action: string; onStart?: () => void }) {
  const empty = !onStart || n === 0;
  return (
    <div className={`flex items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-3 ${empty ? 'opacity-60' : ''}`}>
      <span aria-hidden="true" className={`flex size-10 shrink-0 items-center justify-center rounded-lg text-lg ${tone}`}>{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="text-[15px]">{title}{n ? ` · ${n}` : ''}</b>
        <span className="text-xs text-muted">{sub}</span>
      </span>
      {empty ? <span className="shrink-0 text-xs text-muted">Nothing to sort</span>
        : <button type="button" className="shrink-0 rounded-lg bg-accent px-3.5 py-2 text-sm font-bold text-accent-ink" onClick={onStart}>{action}</button>}
    </div>
  );
}

const HF_LABEL: Record<string, string> = { fits: 'Fits', between: 'Next for', ahead: 'Next for', outgrown: 'Outgrown', style: 'Nobody’s style', unknown: 'Size unknown' };
type Pane = 'type' | 'fit' | 'size' | 'color' | 'status' | 'gender';

function TickBtn({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} onClick={onClick} className="flex min-h-12 w-full items-center gap-3 border-b border-line/60 text-left text-sm">
      <Tick on={on} /><span className="flex items-center gap-1.5">{children}</span>
    </button>
  );
}

/** Anything else: tick any pieces (search and the closet's filters), then the same survey as the reminders. */
function AnythingElse({ data, onCancel, onNext }: { data: CleanupData; onCancel: () => void; onNext: (p: SortPrompt) => void }) {
  const { items, groups, sizes } = data;
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [filtering, setFiltering] = useState(false);
  const [pane, setPane] = useState<Pane>('type');
  const NONE = { group: [], type: [], fit: [], size: [], color: [], status: [], gender: [] };
  const [f, setF] = useState<Record<'group' | Pane, string[]>>(NONE);
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  const tick = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: x[k].includes(v) ? x[k].filter((y) => y !== v) : [...x[k], v] }));
  const filterCount = Object.values(f).reduce((t, v) => t + v.length, 0);
  const typeGroups = useMemo(() => groups.map((g) => ({ ...g, types: [...new Map(items.filter((i) => i.groupId === g.id).map((i) => [i.typeId, i.typeName])).entries()].map(([id, name]) => ({ id, name })) })).filter((g) => g.types.length), [groups, items]);
  const fitOf = (i: PickItem) => (i.hf?.kind === 'fits' ? 'now' : i.hf?.kind === 'between' || i.hf?.kind === 'ahead' ? 'later' : i.hf?.kind === 'outgrown' ? 'past' : 'unknown');
  const needle = q.trim().toLowerCase();
  const shown = items.filter((i) => (!needle || i.name.toLowerCase().includes(needle) || i.typeName.toLowerCase().includes(needle))
    && ((!f.group.length && !f.type.length) || f.group.includes(i.groupId) || f.type.includes(i.typeId))
    && (!f.fit.length || f.fit.includes(fitOf(i)))
    && (!f.size.length || (i.sizeOrders ?? []).some((o) => f.size.includes(String(o))))
    && (!f.color.length || f.color.includes(i.color ?? 'none'))
    && (!f.status.length || f.status.includes(i.status ?? 'active'))
    && (!f.gender.length || f.gender.includes(i.gender ?? 'none')));
  // "Next for Georgie", "Fits Mia and Ava" (just "Fits" with one child).
  const fitText = (hf: { kind: string; kids: string[] }) => {
    const names = hf.kids.map((k) => data.kidNames[k]).filter(Boolean);
    const who = names.length > 2 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names.join(' and ');
    if ((hf.kind === 'between' || hf.kind === 'ahead') && who) return `Next for ${who}`;
    if (hf.kind === 'fits' && who && Object.keys(data.kidNames).length > 1) return `Fits ${who}`;
    return HF_LABEL[hf.kind] ?? 'Size unknown';
  };
  const [groupBy, setGroupBy] = useGroupBy('cleanup-else', 'type');
  const groupNames = useMemo(() => new Map(groups.map((g) => [g.id, g.name])), [groups]);
  const keys: GroupKeys<PickItem> = {
    id: (i) => i.id,
    size: (i) => {
      const o = i.sizeOrders?.length ? Math.min(...i.sizeOrders) : null;
      const z = o === null ? undefined : sizes.find((x) => x.order === o);
      return z ? { order: z.order, label: z.name } : null;
    },
    type: (i) => groupNames.get(i.groupId) ?? i.typeName,
    who: (i) => {
      if (!i.hf) return '';
      const names = i.hf.kids.map((k) => data.kidNames[k]).filter(Boolean);
      const w = names.join(' and ');
      if (i.hf.kind === 'fits' && w) return `Fits ${w}`;
      if ((i.hf.kind === 'between' || i.hf.kind === 'ahead') && w) return `Next for ${w}`;
      if (i.hf.kind === 'outgrown') return 'Outgrown';
      return i.hf.kind === 'style' ? 'Nobody here' : '';
    },
    tags: (i) => data.tagsOf[i.id] ?? [],
  };
  const STATUS_KEPT = STATUSES.filter(([v]) => ['active', 'stored', 'daycare'].includes(v)) as [string, string][];

  function next() {
    const list = items.filter((i) => picked.has(i.id));
    const sizesText = [...new Set(list.map((i) => i.sizeText).filter(Boolean))];
    onNext({
      key: 'pick',
      kind: 'sort',
      rowTitle: 'Anything else',
      rowNote: '',
      intro: 'Anything else',
      childIds: [],
      questions: [{
        id: 'pick',
        title: `${list.length} piece${list.length === 1 ? '' : 's'} you picked`,
        pieces: list.map((i) => ({ item: { id: i.id, name: i.name, photoUrl: i.photoUrl, cutout: i.cutout, icon: i.icon, sizeText: i.sizeText, typeName: i.typeName }, tags: [] })),
        options: [
          { value: 'store', label: 'Store them', sub: 'Out of use for now; still counted toward goals they fit' },
          { value: 'donated', label: 'Donate', sub: 'Giving to family or friends too. Stays in the closet history' },
          { value: 'sold', label: 'Sell', sub: 'Stays in the closet history' },
          { value: 'active', label: 'Unpack them', sub: 'Back in use, ready to wear' },
        ],
        initial: 'store',
        tag: `${sizesText.length && sizesText.length <= 2 ? `${sizesText.join(', ')} · ` : ''}stored`,
      }],
    });
  }

  const panes: { key: Pane; label: string; options: [string, string][] }[] = [
    { key: 'type', label: 'Item type', options: [] },
    { key: 'fit', label: 'Fit', options: [['now', 'Fits now'], ['later', 'Up next'], ['past', 'Outgrown'], ['unknown', 'Unknown']] },
    { key: 'size', label: 'Size', options: sizes.map((z) => [String(z.order), z.name]) },
    { key: 'color', label: 'Color', options: [...COLORS.map(([v, l]) => [v, l] as [string, string]), ['none', 'Not set']] },
    { key: 'status', label: 'Status', options: STATUS_KEPT },
    { key: 'gender', label: 'Gender', options: [...GENDERS.map(([v, l]) => [v, l] as [string, string]), ['none', 'Not set']] },
  ];
  const cur = panes.find((x) => x.key === pane)!;

  return (
    <>
      <h2 className="shrink-0 text-lg font-extrabold">Anything else: pick pieces</h2>
      <div className="flex shrink-0 gap-2">
        <input className={`${inputCls} min-w-0 flex-1`} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the closet" aria-label="Search the closet" />
        <button type="button" onClick={() => setFiltering(true)} aria-expanded={filtering}
          className={`flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-bold ${filterCount ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-surface'}`}>
          Filters{filterCount > 0 && <span className="flex size-5 items-center justify-center rounded-full bg-accent text-[11px] text-accent-ink">{filterCount}</span>}
        </button>
      </div>
      <div className="-mx-4 flex shrink-0 gap-1.5 overflow-x-auto px-4 pb-0.5" role="group" aria-label="Status">
        {[['', 'All'] as [string, string], ...STATUS_KEPT].map(([v, l]) => {
          const on = v ? f.status.includes(v) : f.status.length === 0;
          const n = v ? items.filter((i) => (i.status ?? 'active') === v).length : items.length;
          return (
            <button key={v || 'all'} type="button" aria-pressed={on} onClick={() => (v ? tick('status', v) : setF((x) => ({ ...x, status: [] })))}
              className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm ${on ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface'}`}>
              {l}<span className={`text-xs ${on ? 'opacity-80' : 'text-muted'}`}>{n}</span>
            </button>
          );
        })}
      </div>
      <div className="flex shrink-0 items-center justify-between gap-2">
        <GroupBySelect value={groupBy} onChange={setGroupBy} />
        <span className="text-sm text-muted">{picked.size} picked</span>
      </div>
      <div data-sheet-scroll className="min-h-0 flex-1 overflow-y-auto">
        {shown.length === 0 ? <p className="text-sm text-muted">Nothing here matches.</p> : (
          <GroupedGrid items={shown} by={groupBy} keys={keys} isOn={(id) => picked.has(id)}
            setMany={(ids, sel) => setPicked((x) => { const n = new Set(x); ids.forEach((id) => (sel ? n.add(id) : n.delete(id))); return n; })}
            card={(i) => {
              const on = picked.has(i.id);
              return (
                <button type="button" role="checkbox" aria-checked={on} onClick={() => setPicked((x) => { const n = new Set(x); if (n.has(i.id)) n.delete(i.id); else n.add(i.id); return n; })}
                    className={`flex h-full w-full flex-col gap-1 rounded-xl p-1.5 text-left text-xs ${on ? 'border-2 border-accent bg-accent-soft' : 'border border-line bg-surface'}`}>
                    <span className="relative block aspect-square rounded-lg bg-bg p-1.5">
                      <BoardPiece item={i} plain />
                      <span className="absolute right-1 top-1 rounded-md bg-surface"><Tick on={on} /></span>
                    </span>
                    <span className="line-clamp-2 min-h-[2lh] font-bold leading-tight [overflow-wrap:anywhere]">{i.name}</span>
                    <span className="mt-auto flex flex-wrap gap-1 text-xs text-muted">
                      {i.sizeText && <span>{i.sizeText}</span>}
                      {i.hf && <span className="rounded-full bg-bg px-1.5">{fitText(i.hf)}</span>}
                      {i.status && i.status !== 'active' && <span className="rounded-full bg-bg px-1.5">{STATUSES.find(([v]) => v === i.status)?.[1]}</span>}
                    </span>
                  </button>
              );
            }} />
        )}
      </div>
      <div className="flex shrink-0 gap-2 border-t border-line pt-3 pb-[calc(0.75rem+var(--safe-bottom))]">
        <button type="button" className={btnGhostCls} onClick={onCancel}>Cancel</button>
        <button type="button" className={`${btnCls} flex-1`} disabled={!picked.size} onClick={next}>{picked.size ? `Next · ${picked.size} piece${picked.size === 1 ? '' : 's'}` : 'Tick pieces to sort'}</button>
      </div>
      {filtering && (
        <Sheet label="Filters" layer="z-[70]" onClose={() => setFiltering(false)} portal bare panelCls="h-[75dvh] max-h-none">
          <div className="flex shrink-0 items-baseline justify-between px-4 pb-2">
            <h2 className="text-lg font-extrabold">Filters</h2>
            <button type="button" className="tap text-sm text-accent underline" onClick={() => setF(NONE)}>Clear all</button>
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-[7rem_1fr] border-t border-line">
            <nav aria-label="Filter by" data-sheet-scroll className="overflow-y-auto bg-bg">
              {panes.map((x) => (
                <button key={x.key} type="button" aria-current={pane === x.key ? 'true' : undefined} onClick={() => setPane(x.key)}
                  className={`flex w-full items-center gap-1.5 border-l-[3px] px-3 py-3.5 text-left text-sm ${pane === x.key ? 'border-accent bg-surface font-extrabold' : 'border-transparent'}`}>
                  {x.label}{(x.key === 'type' ? f.group.length + f.type.length : f[x.key].length) > 0 && <span aria-label="(set)" className="size-1.5 rounded-full bg-accent" />}
                </button>
              ))}
            </nav>
            <div data-sheet-scroll className="overflow-y-auto px-4 pb-4">
              {cur.key === 'type' ? typeGroups.map((g) => {
                const open = openGroups.includes(g.id);
                return (
                  <div key={g.id}>
                    <div className="flex items-center gap-2">
                      <TickBtn on={f.group.includes(g.id)} onClick={() => tick('group', g.id)}>{g.name}</TickBtn>
                      <button type="button" aria-expanded={open} onClick={() => setOpenGroups((o) => (open ? o.filter((x) => x !== g.id) : [...o, g.id]))}
                        className="flex min-h-12 shrink-0 items-center border-b border-line/60 pl-1 text-xs text-muted">
                        {g.types.length} type{g.types.length === 1 ? '' : 's'} <span aria-hidden="true" className={`ml-1 inline-block ${open ? 'rotate-90' : ''}`}>›</span>
                      </button>
                    </div>
                    {open && <div className="pl-6">{g.types.map((t) => <TickBtn key={t.id} on={f.type.includes(t.id)} onClick={() => tick('type', t.id)}>{t.name}</TickBtn>)}</div>}
                  </div>
                );
              }) : cur.options.map(([v, l]) => (
                <TickBtn key={v} on={f[cur.key].includes(v)} onClick={() => tick(cur.key, v)}>
                  {cur.key === 'color' && v !== 'none' && <ColorDot color={v} className="size-4" />}{l}
                </TickBtn>
              ))}
            </div>
          </div>
          <div className="shrink-0 border-t border-line px-4 pb-[calc(0.75rem+var(--safe-bottom))] pt-3">
            <button type="button" className={`${btnCls} w-full justify-center`} onClick={() => setFiltering(false)}>{shown.length ? `Show ${shown.length} piece${shown.length === 1 ? '' : 's'}` : 'No matches'}</button>
          </div>
        </Sheet>
      )}
    </>
  );
}

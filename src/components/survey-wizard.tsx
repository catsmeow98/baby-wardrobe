'use client';

import Link from 'next/link';

import { Crown, PremiumLock } from '@/components/premium';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CHANGES, FREQ, FREQ_KEYS, MONTH_NAMES, PJ_CHANGE, SPARE, SURVEY_SIZES, answersToParams, coldOf, samePieces, partText, typicalGroups, copyPart, weekCover, defaultAnswers, defaultSizes, displaySize, laterSizes, monthClass, normalizeGroups, sizeWindow, suggestGear, typicalFor, stageForWeather, weatherKinds,
  type Answers, type ChangesKey, type Combo, type Freq, type Occasion, type PickOption, type PjKey, type SizeWindow, type SpareKey, type StageAnswers, type MonthClass,
  windowLabel,
} from '@/lib/domain';
import { buildSteps, previousSize, sizeStepId, startStepId } from '@/lib/survey-flow';
import { saveSurveyDraft, clearSurveyDraft } from '@/app/(app)/survey/actions';
import { ItemPicker } from '@/components/item-tiles';
import { ComboEditor } from '@/components/combo-editor';
import { SectionProgress, SECTIONS, type SectionKey } from '@/components/section-progress';
import { Sheet } from '@/components/sheet';
import { ItemIcon } from '@/components/item-icon';
import { btnCls as btnBase, btnGhostCls, inputCls, labelCls } from '@/components/ui';

const btnCls = `${btnBase} disabled:opacity-50`;

const MAX_COMBOS = 6;
const MAX_PIECES = 8;
const MAX_GEAR = 12;
const MONTH_SHORT = MONTH_NAMES.map((m) => m.slice(0, 3));
const LAUNDRY_DAYS = [1, 2, 3, 4, 5, 7, 10, 14];
/** Days a week, short enough for a row of buttons (the full label is read out). */
const FREQ_SHORT: Record<Freq, string> = { lt1: '<1', '1-2': '1-2', '3-4': '3-4', '5-6': '5-6', '7': 'Daily' };

const OCC_WHY: Record<Occasion, string> = {
  sleep: 'Pajamas and sleep sacks are worn every night, so they usually need the most backups. We use how often they are washed to work out how many.',
  day: 'Everyday outfits are what you go through fastest. Each outfit is a set of pieces worn together, and how many days a week it is worn.',
  dressy: 'Optional. Dressy clothes are worn rarely, so we only count a few. Leave it empty if baby does not wear them at this size.',
};

function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`rounded-xl border px-4 py-3 text-left ${on ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface'}`}>
      {children}
    </button>
  );
}

function Screen({ title, why, children }: { title: string; why?: string; children: React.ReactNode }) {
  // "Why we ask" is a small (i) after the question that opens a short note under it.
  const [tip, setTip] = useState(false);
  useEffect(() => setTip(false), [title]);
  return (
    <section className="flex flex-col gap-4">
      <div className="relative">
        <h1 className="font-display text-2xl font-bold">
          {title}
          {why && (
            <button type="button" aria-label="Why we ask" aria-expanded={tip} onClick={() => setTip((t) => !t)}
              className="ml-1.5 inline-flex size-6 items-center justify-center rounded-full border-[1.5px] border-muted align-middle font-sans text-xs font-extrabold text-muted">i</button>
          )}
        </h1>
        {why && tip && (
          <p role="note" onClick={() => setTip(false)} className="absolute inset-x-0 top-full z-10 mt-1.5 rounded-xl bg-ink px-3 py-2.5 text-sm text-bg shadow-lg">{why}</p>
        )}
      </div>
      {children}
    </section>
  );
}

/** A tappable row in a list card: a label on the left, the current answer and › on the right. */
function Row({ label, value, onClick, muted = false }: { label: React.ReactNode; value: React.ReactNode; onClick?: () => void; muted?: boolean }) {
  const inner = (
    <>
      <span className="min-w-0">{label}</span>
      <span className={`shrink-0 text-right font-bold ${muted ? 'text-muted' : ''}`}>{value}{onClick ? ' ›' : ''}</span>
    </>
  );
  return onClick
    ? <button type="button" onClick={onClick} className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left text-sm">{inner}</button>
    : <div className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-sm">{inner}</div>;
}
const OCC_LIST: Record<Occasion, string> = { sleep: 'Sleep outfits', day: 'Daytime outfits', dressy: 'Dressy outfits' };
const daysPill = (f: Freq): string => (f === '7' ? 'Daily' : f === 'lt1' ? '<1 day' : `${FREQ_SHORT[f]} days`);

/**
 * The goal survey, a few questions at a time. All answers live in this component while the person moves between screens, and the
 * browser's Back button steps back one screen. At the end the answers go into the address of the results page, which works out
 * the suggestions on the server with the same engine as before.
 */
export function SurveyWizard({ initial, startStep, options, gearOptions, windows, currentSize, allowedSizes, monthClasses, placeName, hasBirthDate, childName, back, note, fresh = false, reseason = false, restarted = false, premium = true, publicList, newSizes = [], newFrom, copiedFrom }: {
  /**
   * The public shopping list (no account): the sizes are fixed, nothing is saved, there are no cold-weather swaps, and the
   * end goes back to the list at this address with the answers added (it holds the birth date and so on).
   */
  publicList?: string;
  /** A first survey: start seasonal clothes with suggestions for each size's months. */
  fresh?: boolean;
  /** A new location: every size's seasonal clothes are suggested again. */
  reseason?: boolean;
  /** Opened with Start over from the results page: forget any survey saved part-way. */
  restarted?: boolean;
  /** Cold-weather swaps are Premium: without it the section is a locked line. */
  premium?: boolean;
  /** Free plan: the only sizes offered (current and next). Undefined offers every size. */
  allowedSizes?: number[];
  /** Shown under the progress bar: whose goals these are, or that a saved survey was picked up. */
  note?: React.ReactNode;
  /** Sizes a copied-from sibling (newFrom) never answered: they start typical, and their screens say so. */
  newSizes?: number[];
  newFrom?: string;
  /** Started from this sibling's answers: said once on the first screen, and the seasonal screen says whose months it follows. */
  copiedFrom?: string;
  initial: Answers;
  startStep?: string;
  options: PickOption[];
  gearOptions: PickOption[];
  windows: Record<number, SizeWindow>;
  currentSize: number | null;
  monthClasses: readonly MonthClass[] | null;
  placeName: string | null;
  hasBirthDate: boolean;
  childName?: string;
  /** Where Exit goes, and where the results page sends the person after saving. */
  back: string;
}) {
  const router = useRouter();
  // Free and the public calculator: no weather swaps. Typical outfits then follow each size's weather instead.
  const noSwapsAll = !premium || publicList !== undefined;
  const kindsOf = (size: number, ans: Answers) =>
    weatherKinds((windows[size] ?? sizeWindow(ans.birthMonth, size)).monthIdx, ans.hot, ans.cold, monthClasses);
  /** The typical answers for a size: as they are, or (no swaps) fitted to the size's weather. */
  const typicalStage = (size: number, ans: Answers): StageAnswers => {
    if (!noSwapsAll) return typicalFor(size);
    const k = kindsOf(size, ans);
    return stageForWeather(typicalFor(size), k.warm, k.cold);
  };
  /** Typical rounds: sizes with the same typical answers, and (no swaps) the same kinds of weather. */
  const roundsFor = (sizes: readonly number[], ans: Answers) =>
    typicalGroups(sizes, noSwapsAll ? (x) => { const k = kindsOf(x, ans); return `${k.warm ? 'w' : ''}${k.cold ? 'c' : ''}`; } : undefined);
  const byWeather = (ans: Answers): Answers => {
    if (!noSwapsAll) return ans;
    const stages = { ...ans.stages };
    for (const size of ans.sizes) { const k = kindsOf(size, ans); stages[size] = stageForWeather(stages[size], k.warm, k.cold); }
    return { ...ans, stages };
  };
  /** Typical answers for these sizes, with each size's seasonal clothes suggested. */
  const typicalAnswers = (birthMonth: number, sizes: readonly number[]): Answers => {
    const d = defaultAnswers(birthMonth, sizes);
    const t = byWeather({ ...d, groups: roundsFor(sizes, d) });
    for (const sz of SURVEY_SIZES) {
      const w = windows[sz] ?? sizeWindow(birthMonth, sz);
      t.stages[sz] = { ...t.stages[sz], gear: suggestGear(w.monthIdx, sz, t.hot, t.cold, monthClasses).filter((k) => gearOptions.some((o) => o.key === k)).slice(0, MAX_GEAR) };
    }
    return t;
  };
  const [a, setA] = useState<Answers>(() => {
    if (!fresh && !reseason) return initial;
    // Seasonal clothes start with what each size's months call for (added to anything already there, such as the
    // calculator's light jacket). A new look after a move starts from the suggestions alone.
    const stages = { ...initial.stages };
    for (const sz of SURVEY_SIZES) {
      const w = windows[sz] ?? sizeWindow(initial.birthMonth, sz);
      const sugg = suggestGear(w.monthIdx, sz, initial.hot, initial.cold, monthClasses).filter((k) => gearOptions.some((o) => o.key === k));
      stages[sz] = { ...stages[sz], gear: [...new Set([...(reseason ? [] : stages[sz].gear), ...sugg])].slice(0, MAX_GEAR) };
    }
    if (reseason) return { ...initial, stages };
    // Typical answers without swaps: rounds split by weather too.
    return byWeather({ ...initial, stages, groups: noSwapsAll ? roundsFor(initial.sizes, initial) : initial.groups });
  });
  const fixedSizes = publicList !== undefined;
  const steps = useMemo(() => buildSteps(a.sizes, { hasLocation: Boolean(monthClasses), groups: a.groups, fixedSizes }), [a.sizes, a.groups, monthClasses, fixedSizes]);
  const first = useRef(startStepId(startStep, buildSteps(initial.sizes, { hasLocation: Boolean(monthClasses), groups: initial.groups, fixedSizes })));
  const [stepId, setStepId] = useState<string>(first.current);
  const [picking, setPicking] = useState<{ occ: Occasion; index: number } | null>(null);
  /** The panel open over an outfit screen: sizes, pajama changes, or one outfit. */
  const [panel, setPanel] = useState<null | 'sizes' | 'pj' | number>(null);
  useEffect(() => setPanel(null), [stepId]);
  /** Quick setup: typical answers for everything after laundry, then only the sizes screen before the results. */
  const [quick, setQuick] = useState(false);
  useEffect(() => { if (restarted) clearSurveyDraft().catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on opening
  useEffect(() => { if (stepId === 'laundry') setQuick(false); }, [stepId]);
  const top = useRef<HTMLDivElement>(null);

  const idx = Math.max(0, steps.findIndex((s) => s.id === stepId));
  const step = steps[idx];
  const size = step.size;
  const who = childName ?? 'baby';
  const labels = useMemo(() => Object.fromEntries([...options, ...gearOptions].map((o) => [o.key, o.name])), [options, gearOptions]);
  const groups = useMemo(() => Object.fromEntries([...options, ...gearOptions].map((o) => [o.key, o.group])), [options, gearOptions]);
  const winOf = (s: number): SizeWindow => windows[s] ?? sizeWindow(a.birthMonth, s);

  // The browser's Back button steps back through the screens.
  useEffect(() => {
    // Opened part-way (a survey saved for later): lay down the screens before it, so Back goes to the screen before rather
    // than out of the survey.
    const at = steps.findIndex((x) => x.id === first.current);
    const before = at > 0 ? steps.slice(0, at).map((x) => x.id) : [];
    window.history.replaceState({ ...window.history.state, s: before[0] ?? first.current }, '');
    for (const id of [...before.slice(1), ...(before.length ? [first.current] : [])]) window.history.pushState({ ...window.history.state, s: id }, '');
    const onPop = (e: PopStateEvent) => {
      const s = (e.state as { s?: string } | null)?.s;
      if (s) {
        setPicking(null);
        setStepId(s);
        top.current?.parentElement?.scrollTo(0, 0);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on opening

  const go = (id: string) => {
    setPicking(null);
    setStepId(id);
    window.history.pushState({ ...window.history.state, s: id }, '');
    top.current?.parentElement?.scrollTo(0, 0);
  };
  const finish = (ans: Answers = a) => {
    if (publicList !== undefined) {
      const [path, query = ''] = publicList.split('?');
      const p = new URLSearchParams(query);
      for (const [k, v] of answersToParams(ans)) p.append(k, v);
      router.push(`${path}?${p.toString()}`);
      return;
    }
    const p = answersToParams(ans);
    p.set('view', 'results');
    if (back !== '/goals') p.set('back', back);
    const fresh = newSizes.filter((n) => ans.sizes.includes(n));
    if (fresh.length) p.set('new', fresh.join(','));
    router.push(`/survey?${p.toString()}`);
  };
  const last = idx === steps.length - 1;
  const next = () => {
    // An outfit question left with no outfits means no goals for it: check that's meant.
    const occNow = step.kind === 'sleep' || step.kind === 'day' || step.kind === 'dressy' ? step.kind : null;
    if (occNow && size !== undefined && a.stages[size][occNow].length === 0
      && !window.confirm(`Are you sure you don't want to add any goals for ${OCC_LIST[occNow].toLowerCase()}?`)) return;
    if (last || (quick && step.kind === 'sizes')) finish();
    else go(steps[idx + 1].id);
  };
  const quickSetup = () => {
    const t = { ...typicalAnswers(a.birthMonth, a.sizes), laundry: a.laundry };
    setA(t);
    if (fixedSizes) return finish(t);
    setQuick(true);
    go('sizes');
  };
  const startOver = async () => {
    if (!window.confirm('Start over with typical answers? Your progress in this survey is cleared. Goals you have already saved do not change until you save new ones.')) return;
    const sizes = defaultSizes(currentSize).filter((x) => !allowedSizes || allowedSizes.includes(x));
    setA(typicalAnswers(a.birthMonth, sizes.length ? sizes : allowedSizes ?? defaultSizes(currentSize)));
    setQuick(false);
    go('laundry');
    try { await clearSurveyDraft(); } catch { /* the reset on screen stands; the old progress may load next time */ }
  };
  const prev = () => window.history.back();
  // Leaving before the results page saves nothing: say so first, and offer to save for later instead.
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string>();
  const saveForLater = async () => {
    setSaving(true);
    setSaveError(undefined);
    try {
      const e = await saveSurveyDraft(answersToParams(a).toString(), step.id);
      if (e) setSaveError(e);
      else router.push(back);
    } catch {
      setSaveError('Could not reach the server. Try again.');
    }
    setSaving(false);
  };
  const leave = () => {
    if (publicList !== undefined) {
      if (window.confirm('Go back to your list without these changes?')) router.push(back);
      return;
    }
    if (window.confirm('Leave the survey without saving? To keep your answers, use Save for later instead. Goals are only changed from the results page at the end.')) router.push(back);
  };

  const set = (patch: Partial<Answers>) => setA((x) => ({ ...x, ...patch }));
  const patchStage = (s: number, fn: (st: StageAnswers) => StageAnswers) => setA((x) => ({ ...x, stages: { ...x.stages, [s]: fn(x.stages[s]) } }));
  const setCombos = (s: number, occ: Occasion, fn: (list: Combo[]) => Combo[]) => patchStage(s, (st) => ({ ...st, [occ]: fn(st[occ]) }));
  /** Picking sizes: while the rounds are still the starting ones, they're worked out again for the new sizes. */
  const setSizes = (sizes: number[]) => setA((x) => {
    const untouched = !x.groups || JSON.stringify(x.groups) === JSON.stringify(roundsFor(x.sizes, x));
    return { ...x, sizes, ...(untouched ? { groups: roundsFor(sizes, x) } : {}) };
  });
  const toggleSize = (s: number) => setSizes((a.sizes.includes(s) ? a.sizes.filter((x) => x !== s) : [...a.sizes, s]).sort((x, y) => x - y));
  const prevSize = size === undefined ? null : previousSize(a.sizes, size);

  // Each outfit question's rounds (see buildSteps): sizes answered together.
  const groupsFor = (occ: Occasion) => (a.groups ? normalizeGroups(a.groups[occ] ?? [], a.sizes) : undefined);
  const roundOf = (lead: number, occ: Occasion) => groupsFor(occ)?.find((g) => g[0] === lead);
  /** The months a round of sizes covers, first size's start to last size's end: "Dec–May", or "All year". */
  const roundMonths = (g: readonly number[]) => {
    const f = winOf(g[0]);
    const l = winOf(g[g.length - 1]);
    if (l.endAge - f.startAge >= 12 || f.months === 'All year' || l.months === 'All year') return 'all year';
    const short = (m: number) => MONTH_NAMES[m].slice(0, 3);
    const a0 = f.monthIdx[0];
    const a1 = l.monthIdx[l.monthIdx.length - 1];
    return a0 === a1 ? short(a0) : `${short(a0)}–${short(a1)}`;
  };
  /** The bold line on an outfit screen: one size with its ages and months, or the round's sizes. */
  const sizeLine = (lead: number, occ: Occasion) => {
    const g = roundOf(lead, occ);
    if (g && g.length > 1) return `${g.length === a.sizes.length ? 'All sizes' : 'These sizes'}: ${g.map((x) => `${displaySize(x)} (${winOf(x).short})`).join(', ')}`;
    const w = winOf(lead);
    return `${displaySize(lead)} · ${windowLabel(w)}`;
  };
  /**
   * Untick a size (it moves to this question's next round, made if needed) or tick one from a later round back in. When a
   * round's first size changes, the round's answers so far go to the new first size.
   */
  const moveSize = (x: number, occ: Occasion) => {
    const groups = groupsFor(occ);
    if (!groups || size === undefined) return;
    const i = groups.findIndex((g) => g[0] === size);
    if (i < 0) return;
    const gs = groups.map((g) => [...g]);
    const lead = gs[i][0];
    let laterMove: [number, number] | null = null;
    if (gs[i].includes(x)) {
      if (gs[i].length === 1) return;
      gs[i] = gs[i].filter((y) => y !== x);
      if (gs[i + 1]) gs[i + 1].push(x);
      else gs.push([x]);
    } else {
      for (const g of gs) {
        const k = g.indexOf(x);
        if (k < 0) continue;
        g.splice(k, 1);
        if (k === 0 && g.length) laterMove = [x, Math.min(...g)];
      }
      gs[i].push(x);
    }
    const newLead = Math.min(...gs[i]);
    const next = normalizeGroups(gs, a.sizes);
    const take = (to: StageAnswers, from: StageAnswers): StageAnswers => copyPart(to, from, occ);
    setA((cur) => {
      const stages = { ...cur.stages };
      if (laterMove) stages[laterMove[1]] = take(stages[laterMove[1]], cur.stages[laterMove[0]]);
      if (newLead !== lead) {
        stages[newLead] = take(stages[newLead], cur.stages[lead]);
        if (!gs[i].includes(lead)) stages[lead] = take(stages[lead], typicalStage(lead, cur));
      }
      return { ...cur, groups: { ...(cur.groups ?? roundsFor(cur.sizes, cur)), [occ]: next }, stages };
    });
    if (newLead !== lead) go(sizeStepId(newLead, occ));
  };
  const occNow = step.kind === 'sleep' || step.kind === 'day' || step.kind === 'dressy' ? step.kind : null;
  const roundNow = size !== undefined && occNow ? roundOf(size, occNow) : undefined;
  // The section this screen is in, and how far through it: the progress bar's sections, and the top line.
  const sectionOf = (k: string): SectionKey => (k === 'sleep' || k === 'day' || k === 'dressy' ? k : k === 'gear' ? 'gear' : 'intro');
  const section = sectionOf(step.kind);
  const inSection = steps.filter((x) => sectionOf(x.kind) === section);
  const sectionFraction = (inSection.findIndex((x) => x.id === step.id) + 1) / Math.max(1, inSection.length);
  const sectionSizes = size !== undefined ? (roundNow && roundNow.length > 1 ? (roundNow.length === a.sizes.length ? 'All sizes' : roundNow.map(displaySize).join(', ')) : displaySize(size)) : '';
  const sectionLabel = `${SECTIONS.find((x) => x.key === section)!.label}${sectionSizes ? ` · ${sectionSizes}` : ''}`;

  /* ---- screens ---- */
  let body: React.ReactNode = null;
  let canNext = true;
  let extra: React.ReactNode = null;

  if (step.kind === 'laundry') {
    body = (
      <Screen title="How often do you do laundry?" why="The longer between loads, the more of everything you need to get through the gap. This is the biggest factor in the numbers.">
        <p className="text-sm text-muted">Days between loads of baby clothes.</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {LAUNDRY_DAYS.map((n) => <Choice key={n} on={a.laundry === n} onClick={() => set({ laundry: n })}><b>{n}</b> {n === 1 ? 'day' : 'days'}</Choice>)}
        </div>
        <div className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface p-3">
          <p className="text-sm"><b>Short on time?</b> Skip the rest and use typical answers.{fixedSizes ? '' : ' You\'ll just pick the sizes.'}</p>
          <button type="button" className={`${btnGhostCls} self-start`} onClick={quickSetup}>Use typical answers for the rest</button>
        </div>
        {!fixedSizes && <p className="text-sm"><button type="button" className="text-muted underline" onClick={startOver}>Start over with typical answers</button></p>}
      </Screen>
    );
  } else if (step.kind === 'changes') {
    body = (
      <Screen title="Outfit changes and spares" why="More changes a day means more daytime outfits. Spares cover daycare, grandparents' houses and blowouts.">
        <h2 className="font-bold">Outfit changes on a typical day</h2>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(CHANGES) as ChangesKey[]).map((k) => <Choice key={k} on={a.changes === k} onClick={() => set({ changes: k })}>{CHANGES[k].label}</Choice>)}
        </div>
        <h2 className="font-bold">Spare outfits to keep on hand</h2>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(SPARE) as SpareKey[]).map((k) => <Choice key={k} on={a.spare === k} onClick={() => set({ spare: k })}>{SPARE[k].label}</Choice>)}
        </div>
      </Screen>
    );
  } else if (step.kind === 'climate') {
    body = (
      <Screen title="What is the weather like?" why="Hot summers and cold winters change how many swimsuits, coats and warm layers you need. Set a location in your account to use real local weather instead.">
        <h2 className="font-bold">Hot summers?</h2>
        <div className="grid grid-cols-2 gap-2"><Choice on={!a.hot} onClick={() => set({ hot: false })}>No</Choice><Choice on={a.hot} onClick={() => set({ hot: true })}>Yes</Choice></div>
        <h2 className="font-bold">Cold winters?</h2>
        <div className="grid grid-cols-2 gap-2"><Choice on={!a.cold} onClick={() => set({ cold: false })}>No</Choice><Choice on={a.cold} onClick={() => set({ cold: true })}>Yes</Choice></div>
      </Screen>
    );
  } else if (step.kind === 'sizes') {
    canNext = a.sizes.length > 0;
    body = (
      <Screen title="Which sizes do you want goals for?" why="Each size gets its own numbers, planned for the months baby is expected to wear it. Skip sizes already outgrown.">
        {quick && <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm">Everything else uses typical answers. You can change them later by going through the survey.</p>}
        {placeName && <p className="text-sm text-muted">Using the weather for {placeName}.</p>}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(allowedSizes ?? SURVEY_SIZES).map((s) => (
            <Choice key={s} on={a.sizes.includes(s)} onClick={() => toggleSize(s)}>
              <b className="block">{displaySize(s)}{s === currentSize ? ' (now)' : ''}</b>
              <span className="text-xs opacity-80">{winOf(s).short}</span>
            </Choice>
          ))}
        </div>
        {allowedSizes ? (
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
            The free plan sets goals for the size baby wears now and the next one. When baby moves up, the next size opens.
            <PremiumLock title="Plan every size" what="Set goals for sizes further ahead, so you can buy on sale, shop out of season and plan for hand-downs." className="inline-flex items-center gap-1 font-bold text-accent">Plan every size <Crown /></PremiumLock>
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btnGhostCls} onClick={() => setSizes(defaultSizes(currentSize))}>Current and next size</button>
              <button type="button" className={btnGhostCls} onClick={() => setSizes(laterSizes(currentSize))}>All sizes from now</button>
            </div>
            <p className="text-xs text-muted">Planning just the next size or two is usually enough. When a new size is close, Home offers to set its goals.</p>
          </>
        )}
        {!canNext && <p role="status" className="text-sm text-warn">Pick at least one size.</p>}
        {!hasBirthDate && (
          <label className={labelCls}>Birth month, or due month
            <select className={`${inputCls} sm:w-60`} value={a.birthMonth} onChange={(e) => set({ birthMonth: Number(e.target.value) })}>
              {MONTH_NAMES.map((m, i) => <option key={m} value={i}>{m}</option>)}
            </select>
            <span className="text-xs">Turns each size&apos;s age range into calendar months.</span>
          </label>
        )}
      </Screen>
    );
  } else if (step.kind === 'gear' && size === undefined) {
    // Seasonal clothes for every size on one screen, started from what each size's months call for.
    body = (
      <Screen title="Coats, hats and seasonal clothing" why={monthClasses
        ? 'Picked for the months baby is expected to wear each size. How many to own depends on how many of those months each piece is in season: at least 1, 2 for 3 or more months, 3 for 5 or more.'
        : 'Picked for the usual seasons in the months baby is expected to wear each size. Change them to suit your weather: 1 of each is counted.'}>
        {a.sizes.map((sz) => {
          const st = a.stages[sz];
          const w = winOf(sz);
          const sugg = suggestGear(w.monthIdx, sz, a.hot, a.cold, monthClasses).filter((k) => gearOptions.some((o) => o.key === k));
          const toggle = (k: string) => patchStage(sz, (x) => ({ ...x, gear: x.gear.includes(k) ? x.gear.filter((y) => y !== k) : x.gear.length < MAX_GEAR ? [...x.gear, k] : x.gear }));
          return (
            <section key={sz} className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3">
              <p className="text-base font-bold text-ink">{displaySize(sz)} · {windowLabel(w)}</p>
              <div className="flex flex-wrap gap-1.5" aria-label={`Months ${w.months}`}>
                {w.monthIdx.map((m, k) => <span key={`${m}-${k}`} className="rounded-md bg-line px-2 py-0.5 text-xs">{MONTH_SHORT[m]}{monthClasses ? ` · ${monthClass(m, a.hot, a.cold, monthClasses)}` : ''}</span>)}
              </div>
              <ItemPicker label={`Seasonal clothing in ${displaySize(sz)}`} options={gearOptions} selected={st.gear} onToggle={toggle} flat />
              {sugg.length === 0 && <span className="text-sm text-muted">No seasonal pieces needed for these months.</span>}
            </section>
          );
        })}
      </Screen>
    );
  } else if (step.kind === 'gear' && size !== undefined) {
    const st = a.stages[size];
    const w = winOf(size);
    const toggle = (k: string) => patchStage(size, (x) => ({ ...x, gear: x.gear.includes(k) ? x.gear.filter((y) => y !== k) : x.gear.length < MAX_GEAR ? [...x.gear, k] : x.gear }));
    const sugg = suggestGear(w.monthIdx, size, a.hot, a.cold, monthClasses).filter((k) => gearOptions.some((o) => o.key === k));
    body = (
      <Screen title={`Coats, hats and seasonal clothing in ${displaySize(size)}?`} why={monthClasses
        ? 'How many to own depends on how many of the months baby wears this size are in season for each piece: at least 1 of anything you choose, 2 for 3 or more months, 3 for 5 or more.'
        : 'Picked for the usual seasons in these months. Change them to suit your weather: 1 of each is counted.'}>
        <p className="text-base font-bold text-ink">{displaySize(size)} · {windowLabel(w)}</p>
        <div className="flex flex-wrap gap-1.5" aria-label={`Months ${w.months}`}>
          {w.monthIdx.map((m, k) => <span key={`${m}-${k}`} className="rounded-md bg-line px-2 py-0.5 text-xs">{MONTH_SHORT[m]}{monthClasses ? ` · ${monthClass(m, a.hot, a.cold, monthClasses)}` : ''}</span>)}
        </div>
        <ItemPicker label="Outerwear and seasonal clothing" options={gearOptions} selected={st.gear} onToggle={toggle} flat />
        {sugg.length === 0 && <span className="text-sm text-muted">No seasonal pieces are needed for these months.</span>}
      </Screen>
    );
    extra = prevSize !== null && (
      <button type="button" className={btnGhostCls} onClick={() => patchStage(size, (x) => ({ ...x, gear: [...a.stages[prevSize].gear] }))}>Same as {displaySize(prevSize)}</button>
    );
  } else if (size !== undefined && (step.kind === 'sleep' || step.kind === 'day' || step.kind === 'dressy')) {
    const occ = step.kind;
    // This round of sizes (answered together), and the sizes in later rounds that can be pulled back into it.
    const roundsHere = groupsFor(occ);
    const round = roundsHere?.find((g) => g[0] === size);
    const later = roundsHere ? roundsHere.slice(roundsHere.findIndex((g) => g[0] === size) + 1).flat() : [];
    const st = a.stages[size];
    const list = st[occ];
    const w = winOf(size);
    const cover = weekCover(list);
    // The kinds of month these sizes are worn in: warm (or mild) months use each outfit's warm pieces, cool and cold (or mild)
    // months its cold version. A size with only one kind needs only that version.
    const roundSizes = round ?? [size];
    const kinds = roundSizes.flatMap((x) => winOf(x).monthIdx.map((m) => monthClass(m, a.hot, a.cold, monthClasses)));
    const hasWarm = kinds.some((k) => k === 'warm' || k === 'mild');
    const hasCold = kinds.some((k) => k === 'cool' || k === 'cold' || k === 'mild');
    const wornWhen = roundSizes.length === 1 ? `${displaySize(size)} is worn ${w.months}` : `${roundSizes.map(displaySize).join(', ')} are worn`;
    if (picking && picking.occ === occ && list[picking.index]) {
      const combo = list[picking.index];
      const toggle = (k: string) =>
        setCombos(size, occ, (l) => l.map((x, j) => (j === picking.index ? { ...x, cats: x.cats.includes(k) ? x.cats.filter((y) => y !== k) : x.cats.length < MAX_PIECES ? [...x.cats, k] : x.cats } : x)));
      const asked = occ === 'sleep' ? `What does ${who} wear to sleep?` : occ === 'day' ? `What does ${who} wear on a typical day?` : `What does ${who} wear for dressy outfits?`;
      body = (
        <Screen title="Which pieces are worn together?" why="Pick everything that goes on at once, such as a long-sleeve bodysuit, pants and socks. Each piece is counted.">
          <div className="flex flex-col gap-0.5 rounded-xl bg-accent-soft px-3 py-2">
            <p className="text-base font-bold text-ink">{sizeLine(size, occ)}</p>
            <p className="text-sm text-muted">{asked} · outfit {picking.index + 1}</p>
          </div>
          <ItemPicker label="Pieces worn together" options={options} selected={combo.cats} onToggle={toggle} />
        </Screen>
      );
      canNext = false;
      extra = null;
    } else {
      const title = occ === 'sleep' ? `What does ${who} wear to sleep?` : occ === 'day' ? `What does ${who} wear on a typical day?` : `What does ${who} wear for dressy outfits?`;
      const sizesTogether = Boolean(round && a.sizes.length > 1);
      // Collapsed, the sizes answered together and the whole stretch of months they are worn.
      const sizesValue = round && sizesTogether
        ? `${round.length === a.sizes.length ? 'All sizes' : round.map(displaySize).join(', ')} · worn ${roundMonths(round)}`
        : sizeLine(size, occ);
      const comboName = (x: Combo) => (x.cats.length ? x.cats.map((k) => labels[k] ?? 'Item').join(' + ') : 'No pieces yet');
      const names = (ks: readonly string[]) => (ks.length ? ks.map((k) => labels[k] ?? 'Item').join(' + ') : 'Nothing');
      // Free (signed in): no weather swaps; an outfit is the same all year, and warm and cold outfits are separate outfits.
      const noSwaps = noSwapsAll;
      // Only cold months: the outfit is shown as its cold version.
      const shown = (x: Combo) => (hasWarm || noSwaps ? x.cats : coldOf(x, occ));
      const editCold = premium && !fixedSizes;
      const closePanel = () => {
        // A combination closed with no pieces is dropped.
        if (typeof panel === 'number' && list[panel] && list[panel].cats.length === 0) setCombos(size, occ, (l) => l.filter((_, j) => j !== panel));
        setPanel(null);
      };
      const editOutfit = (i: number, change: Partial<Combo>) => setCombos(size, occ, (l) => l.map((y, j) => (j === i ? { ...y, ...change } : y)));
      /** Changing the warm pieces: the cold version follows unless it was edited. With only cold months, the cold version is what's edited. */
      const editShown = (i: number, cats: string[]) => (hasWarm ? editOutfit(i, { cats }) : editOutfit(i, { cold: cats, ...(list[i].cats.length ? {} : { cats }) }));
      const open = typeof panel === 'number' ? list[panel] : undefined;
      body = (
        <Screen title={title} why={OCC_WHY[occ]}>
          <div className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface">
            <Row label="Sizes" value={sizesValue} onClick={sizesTogether ? () => setPanel('sizes') : undefined} />
            {occ === 'sleep' && <Row label="Pajamas changed" value={PJ_CHANGE[st.pj].label} onClick={() => setPanel('pj')} />}
          </div>

          <div className="flex flex-col gap-1.5">
            {(() => {
              // Clear all: no outfits for this question, to build from scratch. Reset: back to the typical ones.
              const typical = copyPart(st, typicalStage(size, a), occ);
              const isTypical = partText(st, occ) === partText(typical, occ);
              return (
                <div className="flex items-center justify-between gap-3 pl-0.5">
                  <p className="text-sm font-extrabold text-muted">{OCC_LIST[occ]}</p>
                  <span className="flex items-center gap-3 text-sm">
                    <button type="button" className="text-accent underline disabled:no-underline disabled:opacity-40" disabled={list.length === 0}
                      onClick={() => patchStage(size, (x) => ({ ...x, [occ]: [] }))}>Clear all</button>
                    <button type="button" className="text-accent underline disabled:no-underline disabled:opacity-40" disabled={isTypical}
                      onClick={() => patchStage(size, (x) => copyPart(x, typicalStage(size, a), occ))}>Reset</button>
                  </span>
                </div>
              );
            })()}
            <div className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface">
              {list.length === 0 && <p className="px-3.5 py-3 text-sm text-muted">{occ === 'dressy' ? 'None. That is fine if baby does not wear dressy clothes.' : `None, so no goals for ${occ === 'sleep' ? 'sleep' : 'daytime'} clothes in ${round && round.length > 1 ? 'these sizes' : 'this size'}.`}</p>}
              {list.map((x, i) => (
                <button key={`${step.id}-${i}-${list.length}`} type="button" onClick={() => setPanel(i)} className="flex w-full items-center gap-2.5 px-3.5 py-3 text-left">
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className={`font-bold ${x.cats.length ? '' : 'text-warn'}`}>{x.cats.length ? names(shown(x)) : comboName(x)}</span>
                    {!noSwaps && hasWarm && hasCold && x.cats.length > 0 && (
                      <span className="text-sm text-muted">❄ {samePieces(coldOf(x, occ), x.cats) ? 'Same in cold weather' : names(coldOf(x, occ))}</span>
                    )}
                  </span>
                  <span className="shrink-0 rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-extrabold text-accent">{daysPill(x.freq)}</span>
                  <span aria-hidden className="text-muted">›</span>
                </button>
              ))}
              {list.length < MAX_COMBOS && (
                <button type="button" className="w-full px-3.5 py-3 text-left text-sm font-extrabold text-accent"
                  onClick={() => { setCombos(size, occ, (l) => [...l, { cats: [], freq: l.length ? '3-4' : '7' }]); setPanel(list.length); }}>+ Add an outfit</button>
              )}
            </div>
          </div>
          {occ !== 'dressy' && list.length > 0 && !cover.fits && (
            <p role="status" className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn">
              These add up to {cover.lo === cover.hi ? cover.lo : `${cover.lo} to ${cover.hi}`} days a week, {cover.hi < 7 ? 'not a full week. Add an outfit or wear one more often.' : 'more than a week. Make one less often; for now the counts are scaled down to 7 days.'}
            </p>
          )}

          {panel === 'sizes' && round && (
            <Sheet label="Sizes" onClose={closePanel} layer="z-[70]">
              <h2 className="font-display text-lg font-bold">Sizes</h2>
              <p className="text-sm text-muted">This answer is for the ticked sizes. Untick one that&apos;s different and you&apos;ll answer it again next.</p>
              {/* Two even columns, and a space kept for the tick, so pills don't move when ticked. */}
              <div className="grid grid-cols-2 gap-2">
                {[...round, ...later].sort((p, q) => p - q).map((x) => {
                  const on = round.includes(x);
                  return (
                    <button key={x} type="button" aria-pressed={on} disabled={on && round.length === 1} onClick={() => moveSize(x, occ)}
                      className={`flex min-w-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-left text-sm font-semibold disabled:opacity-60 ${on ? 'border-accent bg-accent text-accent-ink' : 'border-accent text-accent'}`}>
                      <span aria-hidden className="w-3.5 shrink-0 text-center">{on ? '✓' : ''}</span>
                      <span className="min-w-0">{displaySize(x)} <span className="font-normal opacity-80">· {winOf(x).short}</span></span>
                    </button>
                  );
                })}
              </div>
            </Sheet>
          )}
          {panel === 'pj' && (
            <Sheet label="Pajamas changed" onClose={closePanel} layer="z-[70]">
              <h2 className="font-display text-lg font-bold">How often are pajamas changed?</h2>
              <div role="radiogroup" aria-label="How often are pajamas changed?" className="flex flex-col gap-2">
                {(Object.keys(PJ_CHANGE) as PjKey[]).map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={st.pj === k} onClick={() => { patchStage(size, (x) => ({ ...x, pj: k })); setPanel(null); }}
                    className={`rounded-xl border px-4 py-3 text-left font-semibold ${st.pj === k ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface'}`}>
                    {PJ_CHANGE[k].label}
                  </button>
                ))}
              </div>
            </Sheet>
          )}
          {typeof panel === 'number' && open && (() => {
            const i = panel;
            const cold = coldOf(open, occ);
            const days = (
              <div role="radiogroup" aria-label="Days a week" className="flex flex-col gap-1.5">
                <span className="text-xs text-muted">Days a week</span>
                <div className="grid grid-cols-5 gap-1">
                  {FREQ_KEYS.map((f) => (
                    <button key={f} type="button" role="radio" aria-checked={open.freq === f} aria-label={FREQ[f].label}
                      onClick={() => editOutfit(i, { freq: f as Freq })}
                      className={`rounded-full border py-1.5 text-sm font-semibold ${open.freq === f ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface'}`}>
                      {FREQ_SHORT[f]}
                    </button>
                  ))}
                </div>
              </div>
            );
            const warmBox = (
              <div className="flex flex-col gap-2 rounded-xl bg-warm-soft p-3">
                <span className="text-xs font-bold uppercase tracking-wide text-warm">☀ Warm weather</span>
                <ComboEditor cats={open.cats} options={options} max={MAX_PIECES} label={`Outfit ${i + 1}, warm weather`} startAdding={open.cats.length === 0}
                  onChange={(cats) => editOutfit(i, { cats })} />
              </div>
            );
            const coldBox = (
              <div className="flex flex-col gap-2 rounded-xl bg-cold-soft p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-cold">❄ Cold weather</span>
                  {editCold && hasWarm && !samePieces(cold, open.cats) && (
                    <button type="button" className="tap text-sm text-accent underline" onClick={() => editOutfit(i, { cold: [...open.cats] })}>Same as warm</button>
                  )}
                </div>
                {editCold || !hasWarm ? (
                  <ComboEditor cats={cold} options={options} max={MAX_PIECES} label={`Outfit ${i + 1}, cold weather`} startAdding={!hasWarm && open.cats.length === 0}
                    onChange={(cats) => (hasWarm ? editOutfit(i, { cold: cats }) : editShown(i, cats))} />
                ) : (
                  <p className="text-sm">{names(cold)}</p>
                )}
                {hasWarm && !open.cold && editCold && <span className="text-xs text-muted">Filled in from the usual swaps. Tap a piece to change it.</span>}
                {hasWarm && !editCold && !fixedSizes && (
                  <PremiumLock title="Change the cold-weather version" what="Say what each outfit becomes in colder months, and the counts follow the months each size is worn."
                    className="tap flex w-fit items-center gap-1.5 text-sm text-accent underline">Change <Crown /></PremiumLock>
                )}
              </div>
            );
            const unused = (kind: 'warm' | 'cold') => (
              <div className={`flex flex-col gap-1 rounded-xl border border-dashed p-3 ${kind === 'warm' ? 'border-warm/40 bg-warm-soft/50' : 'border-cold/40 bg-cold-soft/50'}`}>
                <span className={`text-xs font-bold uppercase tracking-wide opacity-75 ${kind === 'warm' ? 'text-warm' : 'text-cold'}`}>{kind === 'warm' ? '☀ Warm weather' : '❄ Cold weather'}</span>
                <span className="text-sm text-muted">Not needed. {wornWhen}, with only {kind === 'warm' ? 'cold' : 'warm'} months.</span>
              </div>
            );
            return (
              <Sheet label={`Outfit ${i + 1}`} onClose={closePanel} layer="z-[70]">
                <h2 className="font-display text-lg font-bold">Outfit {i + 1}</h2>
                {days}
                {noSwaps ? (
                  <>
                    <ComboEditor cats={open.cats} options={options} max={MAX_PIECES} label={`Outfit ${i + 1}`} startAdding={open.cats.length === 0}
                      onChange={(cats) => editOutfit(i, { cats, cold: [...cats] })} />
                    {hasWarm && hasCold && (
                      <p className="text-xs text-muted">
                        {wornWhen.replace(/^./, (c) => c.toUpperCase())}, through warm and cold months. Add a separate outfit for each kind of weather.{' '}
                        {!fixedSizes && <PremiumLock title="Weather swaps" what="Each outfit switches to warmer pieces in cold months by itself, and the counts follow the months each size is worn."
                          className="inline-flex items-center gap-1 text-accent underline">Weather swaps <Crown /></PremiumLock>}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    {hasWarm && warmBox}
                    {hasCold && coldBox}
                    {!hasCold && unused('cold')}
                    {!hasWarm && unused('warm')}
                  </>
                )}
                <div><button type="button" className="tap text-sm text-bad underline" onClick={() => { setCombos(size, occ, (l) => l.filter((_, j) => j !== i)); setPanel(null); }}>Remove outfit</button></div>
              </Sheet>
            );
          })()}
        </Screen>
      );
      // Copy from the round before (rounds), or the size before (older surveys).
      const prevRound = roundsHere ? roundsHere[roundsHere.findIndex((g) => g[0] === size) - 1] : undefined;
      const copyFrom = roundsHere ? (prevRound ? prevRound[0] : null) : prevSize;
      extra = copyFrom !== null && (
        <button type="button" className={btnGhostCls}
          onClick={() => {
            const from = a.stages[copyFrom];
            patchStage(size, (x) => copyPart(x, from, occ));
          }}>
          Same as {prevRound ? prevRound.map(displaySize).join(', ') : displaySize(copyFrom)}
        </button>
      );
    }
  }


  // pr-0!: the app gives a page's first row room for the gear in its corner (see the app layout); the survey covers the
  // whole screen, so it takes none.
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto overflow-x-hidden bg-bg pr-0! pt-[var(--safe-top)]">
      {/* A solid strip under the phone's status bar, so the page doesn't scroll behind the clock. */}
      <div aria-hidden className="fixed inset-x-0 top-0 z-[60] h-[var(--safe-top)] bg-bg" />
      <div ref={top} className="mx-auto flex w-full min-w-0 max-w-xl flex-col gap-5 px-4 pb-[calc(8rem+var(--safe-bottom))] pt-3">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-sm text-muted">
            <span className="min-w-0">{sectionLabel}</span>
            <span className="flex items-center gap-3">
              {!fixedSizes && <button type="button" className="font-semibold text-accent underline" disabled={saving} onClick={saveForLater}>{saving ? 'Saving…' : 'Save for later'}</button>}
              <button type="button" className="underline" onClick={leave}>Exit</button>
            </span>
          </div>
          {saveError && <p role="alert" className="text-sm text-bad">{saveError}</p>}
          {note}
          {copiedFrom && idx === 0 && <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">Started from {copiedFrom}&apos;s answers. Change anything that differs.</p>}
          {copiedFrom && step.kind === 'gear' && <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">Suggestions align to {childName ? `${childName}’s` : 'this child’s'} seasons, not {copiedFrom}&apos;s.</p>}
          {newFrom && size !== undefined && occNow && (() => {
            const here = (roundNow ?? [size]).filter((n) => newSizes.includes(n));
            return here.length > 0 && <p className="rounded-lg border border-hi bg-hi/25 px-3 py-2 text-sm">{newFrom} had no answers for {here.map(displaySize).join(', ')}. Typical outfits are filled in; check them.</p>;
          })()}
          <SectionProgress current={section} fraction={sectionFraction} />
        </div>
        {body}
        {extra && (
          <div className="flex flex-wrap items-center gap-2">
            {extra}
          </div>
        )}
      </div>
      <div className="fixed inset-x-0 bottom-0 z-[60] border-t border-line bg-bg px-3 pt-3 pb-[calc(0.75rem+var(--safe-bottom))]">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          {picking ? <span /> : idx > 0 ? <button type="button" className={btnGhostCls} onClick={prev}>Back</button> : <button type="button" className={btnGhostCls} onClick={leave}>Exit</button>}
          <span className="flex-1" />
          {picking ? (
            <button type="button" className={btnCls} onClick={() => {
              if (size !== undefined && picking && a.stages[size][picking.occ][picking.index]?.cats.length === 0) setCombos(size, picking.occ, (l) => l.filter((_, j) => j !== picking.index));
              setPicking(null);
            }}>Done</button>
          ) : (
            <button type="button" className={btnCls} onClick={next} disabled={!canNext} aria-disabled={!canNext}>{last || (quick && step.kind === 'sizes') ? (fixedSizes ? 'See my list' : 'See my goals') : 'Next'}</button>
          )}
        </div>
      </div>
    </div>
  );
}


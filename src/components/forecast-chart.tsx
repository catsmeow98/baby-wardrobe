'use client';

import { useRef, useState } from 'react';
import { lengthAt, sizeFor, UPPER, type Forecast, type Sex } from '@/lib/domain';
import { ageText } from '@/lib/age-text';

const W = 640;
const H = 300;
const PAD = { l: 40, r: 12, t: 14, b: 26 };
const Z97 = 1.881;

/**
 * The growth chart: the 3rd, 50th and 97th percentile lines, the measurements, today, the projection (dashed) with its likely
 * range (shaded), and dashed lines where the chosen size chart moves up a size. Tap anywhere on it to see that month (or the
 * nearest measurement): age, likely length and size.
 */
export function ForecastChart({ f, sex, offset, sizeNames, color = 'var(--color-accent)' }: {
  /** The child's color, for their projection and measurements. */
  color?: string;
  f: Forecast;
  sex: Sex;
  /** The chosen brand's offset in inches (0 for the standard chart). */
  offset: number;
  /** Size name by size order, for labelling the size lines and the picked point. */
  sizeNames: Record<number, string>;
}) {
  const sizeLabel = (order: number) => sizeNames[order] ?? '';
  const svg = useRef<SVGSVGElement>(null);
  const [pick, setPick] = useState<{ kind: 'row' | 'point'; i: number } | null>(null);
  const nowAge = f.rows[0].age;
  const endAge = f.rows[f.rows.length - 1].age;
  const startAge = Math.max(0, Math.floor(Math.min(nowAge, ...f.points.map((p) => p.age)) - 1));
  const span = Math.max(1, endAge - startAge);
  const ages = Array.from({ length: 41 }, (_, i) => startAge + (span * i) / 40);
  const curve = (z: number) => ages.map((a) => [a, lengthAt(sex, a, z)] as const);
  const lines = { p3: curve(-Z97), p50: curve(0), p97: curve(Z97) };

  const ys = [...lines.p3.map((p) => p[1]), ...lines.p97.map((p) => p[1]), ...f.rows.flatMap((r) => [r.low, r.high]), ...f.points.map((p) => p.lengthIn)];
  const yMin = Math.floor(Math.min(...ys) / 2) * 2;
  const yMax = Math.ceil(Math.max(...ys) / 2) * 2;
  const x = (a: number) => PAD.l + ((a - startAge) / span) * (W - PAD.l - PAD.r);
  const y = (inch: number) => H - PAD.b - ((inch - yMin) / (yMax - yMin)) * (H - PAD.t - PAD.b);
  const path = (pts: readonly (readonly [number, number])[]) => pts.map(([a, v], i) => `${i ? 'L' : 'M'}${x(a).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const band = `${path(f.rows.map((r) => [r.age, r.high] as const))} ${f.rows.slice().reverse().map((r) => `L${x(r.age).toFixed(1)},${y(r.low).toFixed(1)}`).join(' ')} Z`;

  const yTicks = Array.from({ length: (yMax - yMin) / 2 + 1 }, (_, i) => yMin + i * 2);
  const step = span > 15 ? 6 : 3;
  const xTicks: number[] = [];
  for (let a = Math.ceil(startAge / step) * step; a <= endAge; a += step) xTicks.push(a);
  // Size lines: the top of each size on the chosen chart, where it falls inside the chart.
  const sizeLines = UPPER.map((u, g) => ({ g, at: u + offset })).filter((s) => s.at > yMin && s.at < yMax);
  const label = (pts: readonly (readonly [number, number])[], text: string) => {
    const [a, v] = pts[2];
    return <text x={x(a) + 2} y={y(v) - 3} className="fill-muted" fontSize="10">{text}</text>;
  };

  // A tap: the nearest measurement if one is within a few points, else the nearest month of the projection.
  const onPick = (e: React.MouseEvent<SVGSVGElement>) => {
    const box = svg.current?.getBoundingClientRect();
    if (!box) return;
    const px = ((e.clientX - box.left) / box.width) * W;
    const py = ((e.clientY - box.top) / box.height) * H;
    const near = f.points.map((p, i) => ({ i, d: Math.hypot(x(p.age) - px, y(p.lengthIn) - py) })).sort((p, q) => p.d - q.d)[0];
    if (near && near.d < 18) return setPick({ kind: 'point', i: near.i });
    const row = f.rows.map((r, i) => ({ i, d: Math.abs(x(r.age) - px) })).sort((p, q) => p.d - q.d)[0];
    setPick(row ? { kind: 'row', i: row.i } : null);
  };
  const picked = pick?.kind === 'row' ? f.rows[pick.i] : null;
  const pickedPoint = pick?.kind === 'point' ? f.points[pick.i] : null;
  const markAge = picked?.age ?? pickedPoint?.age;
  const markLen = picked?.mid ?? pickedPoint?.lengthIn;
  const monthName = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  return (
    <div className="flex flex-col gap-2">
    <svg ref={svg} onClick={onPick} viewBox={`0 0 ${W} ${H}`} className="h-auto w-full cursor-crosshair touch-manipulation" role="img"
      aria-label={`Growth chart from ${Math.round(startAge)} to ${Math.round(endAge)} months: measurements, the projected length and the 3rd, 50th and 97th percentiles.`}>
      {yTicks.map((t) => (
        <g key={t}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth="0.5" />
          <text x={PAD.l - 6} y={y(t) + 3} textAnchor="end" fontSize="10" className="fill-muted">{t}&quot;</text>
        </g>
      ))}
      {sizeLines.map((s) => (
        <g key={s.g}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(s.at)} y2={y(s.at)} stroke="var(--color-warn)" strokeWidth="0.8" strokeDasharray="4 3" opacity="0.7" />
          {sizeLabel(s.g + 1) && <text x={W - PAD.r - 2} y={y(s.at) - 3} textAnchor="end" fontSize="9" className="fill-muted">{sizeLabel(s.g + 1)} above</text>}
        </g>
      ))}
      {xTicks.map((a) => (
        <text key={a} x={x(a)} y={H - 8} textAnchor="middle" fontSize="10" className="fill-muted">{a} mo</text>
      ))}

      <path d={path(lines.p3)} fill="none" stroke="var(--color-muted)" strokeWidth="0.8" opacity="0.6" />
      <path d={path(lines.p50)} fill="none" stroke="var(--color-muted)" strokeWidth="0.8" opacity="0.6" />
      <path d={path(lines.p97)} fill="none" stroke="var(--color-muted)" strokeWidth="0.8" opacity="0.6" />
      {label(lines.p3, '3rd')}
      {label(lines.p50, '50th')}
      {label(lines.p97, '97th')}

      <path d={band} fill={color} opacity="0.18" />
      <path d={path(f.rows.map((r) => [r.age, r.mid] as const))} fill="none" stroke={color} strokeWidth="2" strokeDasharray="6 4" />

      <line x1={x(nowAge)} x2={x(nowAge)} y1={PAD.t} y2={H - PAD.b} stroke="var(--color-muted)" strokeWidth="0.8" />
      <text x={x(nowAge) + 4} y={PAD.t + 8} fontSize="10" className="fill-muted">today</text>

      {f.points.map((p, i) => (
        <circle key={i} cx={x(p.age)} cy={y(p.lengthIn)} r="4" fill={color}>
          <title>{`${p.lengthIn} in at ${p.age.toFixed(1)} months`}</title>
        </circle>
      ))}

      {markAge !== undefined && markLen !== undefined && (
        <g pointerEvents="none">
          <line x1={x(markAge)} x2={x(markAge)} y1={PAD.t} y2={H - PAD.b} stroke="var(--color-ink)" strokeWidth="1" opacity="0.5" />
          <circle cx={x(markAge)} cy={y(markLen)} r="6" fill="none" stroke="var(--color-ink)" strokeWidth="2" />
        </g>
      )}
    </svg>
    {/* What's at the tapped point. */}
    <div aria-live="polite" className="min-h-14 rounded-lg bg-bg px-3 py-2 text-sm">
      {picked ? (
        <>
          <p className="font-bold">{monthName(picked.date)}{pick?.i === 0 ? ' (now)' : ''} · {ageText(picked.age)} old</p>
          <p className="text-muted">Likely {picked.low.toFixed(1)}–{picked.high.toFixed(1)} in · size <b className="text-ink">{sizeLabel(sizeFor(picked.mid, offset))}</b></p>
        </>
      ) : pickedPoint ? (
        <>
          <p className="font-bold">Measured at {ageText(pickedPoint.age)} old</p>
          <p className="text-muted">{pickedPoint.lengthIn} in · size <b className="text-ink">{sizeLabel(sizeFor(pickedPoint.lengthIn, offset))}</b></p>
        </>
      ) : <p className="text-muted">Tap the chart to see an age, its likely length and size.</p>}
    </div>
    </div>
  );
}

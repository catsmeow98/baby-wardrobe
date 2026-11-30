'use client';

import { useRouter } from 'next/navigation';

/** A compact drop-down filter that goes to another address when changed (in place of a row of chips). */
export function NavSelect({ label, value, options, base }: { label: string; value: string; options: { value: string; label: string; href: string }[]; base?: string }) {
  const router = useRouter();
  return <FilterSelect label={label} value={value} base={base} options={options} onChange={(v) => { const o = options.find((x) => x.value === v); if (o) router.push(o.href); }} />;
}

/** The look shared by the drop-down filters: a small rounded select with its label inside for screen readers. */
/** base: the unfiltered choice (the first option unless given); any other choice is highlighted. */
export function FilterSelect({ label, value, options, onChange, base }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void; base?: string }) {
  const on = value !== (base ?? options[0]?.value ?? '');
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}
      className={`h-9 min-w-0 max-w-[48%] shrink rounded-full border px-3 pr-8 text-sm sm:max-w-none ${on ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-line bg-surface'}`}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

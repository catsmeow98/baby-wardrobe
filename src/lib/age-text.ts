/** An age in months, as people say it: "2 weeks", "3 months", "1 year 2 months". */
export function ageText(months: number): string {
  if (months < 0) return 'Not born yet';
  if (months < 1) {
    const w = Math.round(months * 4.35);
    return w <= 0 ? 'Newborn' : `${w} week${w === 1 ? '' : 's'}`;
  }
  const m = Math.floor(months + 0.05);
  if (m < 24) return `${m} month${m === 1 ? '' : 's'}`;
  const y = Math.floor(m / 12);
  const r = m % 12;
  return `${y} year${y === 1 ? '' : 's'}${r ? ` ${r} month${r === 1 ? '' : 's'}` : ''}`;
}

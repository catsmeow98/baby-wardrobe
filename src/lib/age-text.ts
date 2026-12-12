/** An age in months, as people say it: "12 days", "3 months", "1 year 2 months". */
export function ageText(months: number): string {
  if (months < 0) return 'Not born yet';
  if (months < 1) {
    const d = Math.round(months * 30.44);
    return d <= 0 ? 'less than a day' : `${d} day${d === 1 ? '' : 's'}`;
  }
  const m = Math.floor(months + 0.05);
  if (m < 24) return `${m} month${m === 1 ? '' : 's'}`;
  const y = Math.floor(m / 12);
  const r = m % 12;
  return `${y} year${y === 1 ? '' : 's'}${r ? ` ${r} month${r === 1 ? '' : 's'}` : ''}`;
}

/** Shown the moment a tab is tapped, while that page's data loads. The tab bar stays put. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="flex animate-pulse flex-col gap-4">
      <div className="h-8 w-40 rounded-lg bg-line" />
      <div className="h-4 w-64 max-w-full rounded bg-line" />
      <div className="h-24 rounded-2xl border border-line bg-surface" />
      <div className="h-24 rounded-2xl border border-line bg-surface" />
    </div>
  );
}

import Link from 'next/link';

/** The sign-in, sign-up and password pages: the name, then the form in a card. */
export function AuthCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex w-full max-w-sm flex-col gap-6">
      <Link href="/" className="font-display text-2xl font-bold">One Size Ahead</Link>
      <div className="rounded-xl border border-line bg-surface p-5">{children}</div>
    </div>
  );
}

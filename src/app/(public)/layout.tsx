import Link from 'next/link';
import { btnCls, btnGhostCls } from '@/components/ui';

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-5 px-4 pb-16 pt-5">
      <header className="flex items-center justify-between gap-3">
        <Link href="/" className="font-display text-xl font-bold">One Size Ahead</Link>
        <nav aria-label="Account" className="flex items-center gap-2">
          <Link className="hidden px-2 text-sm font-bold text-accent hover:underline sm:inline" href="/#tools">Free tools</Link>
          <Link className={btnGhostCls} href="/login">Sign in</Link>
          <Link className={btnCls} href="/signup">Create account</Link>
        </nav>
      </header>
      {children}
      <footer className="mt-8 flex flex-col gap-6 border-t border-line pt-6 text-sm">
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
          <div className="col-span-2 flex flex-col gap-2 sm:col-span-1">
            <Link href="/" className="font-display text-lg font-bold">One Size Ahead</Link>
            <span className="text-muted">The right clothes, ready before they’re needed.</span>
          </div>
          <nav aria-label="Free tools" className="flex flex-col gap-1.5">
            <b>Free tools</b>
            <Link className="text-muted hover:text-ink" href="/size-timeline">Map it out</Link>
            <Link className="text-muted hover:text-ink" href="/calculator">Make a shopping list</Link>
          </nav>
          <nav aria-label="Account" className="flex flex-col gap-1.5">
            <b>Account</b>
            <Link className="text-muted hover:text-ink" href="/signup">Create account</Link>
            <Link className="text-muted hover:text-ink" href="/login">Sign in</Link>
          </nav>
          {/* Placeholders: link these once the pages and the support address exist. */}
          <div className="flex flex-col gap-1.5">
            <b>About</b>
            <span className="text-muted">Privacy policy (soon)</span>
            <span className="text-muted">Terms of service (soon)</span>
            <span className="text-muted">Contact (soon)</span>
          </div>
        </div>
        {/* Placeholder for the email sign-up box (waitlist / newsletter). */}
        <p className="text-xs text-muted">
          Suggestions are a starting point based on common routines, not medical or sizing advice. Every baby is different.
        </p>
      </footer>
    </div>
  );
}

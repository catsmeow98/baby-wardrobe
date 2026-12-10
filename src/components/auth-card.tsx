import Link from 'next/link';
import { inApp } from '@/lib/in-app';

/** The sign-in, sign-up and password pages: the name, then the form in a card. */
export async function AuthCard({ children }: { children: React.ReactNode }) {
  // In the app, the name leads back to the app's start screen rather than the website.
  const home = (await inApp()) ? '/app' : '/';
  return (
    <div className="flex w-full max-w-sm flex-col gap-6">
      <Link href={home} className="font-display text-2xl font-bold">One Size Ahead</Link>
      <div className="rounded-xl border border-line bg-surface p-5">{children}</div>
    </div>
  );
}

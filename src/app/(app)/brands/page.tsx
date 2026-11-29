import type { Metadata } from 'next';
import Link from 'next/link';
import { getContext } from '@/lib/context';
import { BrandsSection } from '@/components/brands-section';

export const metadata: Metadata = { title: 'Brands' };

/** Brands, under Settings: add, rename, set how each runs against the size chart, or delete. */
export default async function BrandsPage({ searchParams }: { searchParams: Promise<{ brandError?: string; brandOk?: string }> }) {
  const sp = await searchParams;
  const ctx = await getContext();
  return (
    <>
      <Link href="/settings" className="text-sm text-accent underline">← Settings</Link>
      <BrandsSection ctx={ctx} error={sp.brandError} ok={sp.brandOk} />
    </>
  );
}

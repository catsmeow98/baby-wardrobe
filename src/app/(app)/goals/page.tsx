import { redirect } from 'next/navigation';

/** Goals now live on Shopping (Need → Goals). Old links, the survey and Copy goals come back through here. */
export default async function GoalsPage({ searchParams }: { searchParams: Promise<{ size?: string; error?: string; saved?: string; ok?: string; kid?: string }> }) {
  const sp = await searchParams;
  const p = new URLSearchParams({ mode: 'goals' });
  if (sp.size && /^\d+$/.test(sp.size)) p.set('size', sp.size);
  if (sp.kid && /^[0-9a-f-]{36}$/i.test(sp.kid)) p.set('kid', sp.kid);
  if (sp.error) p.set('error', sp.error);
  else if (sp.saved) p.set('ok', 'Goals saved.');
  else if (sp.ok) p.set('ok', sp.ok.slice(0, 120));
  redirect(`/shopping?${p}`);
}

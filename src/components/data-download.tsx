'use client';

import { useState } from 'react';
import { isNative, plugin } from '@/lib/native';

/**
 * A download link for a spreadsheet file. On the website it downloads as usual. In the Android app, where the built-in
 * browser can't save downloads, it saves the file to the app's cache and opens the phone's share sheet (save to Files,
 * email it, and so on).
 */
export function DataDownload({ href, filename, label, className }: { href: string; filename: string; label: string; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const share = async (e: React.MouseEvent) => {
    const fs = plugin('Filesystem');
    const sh = plugin('Share');
    if (!isNative() || !fs || !sh) return; // the website, or an older app build: the normal download
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const res = await fetch(href, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      const text = await res.text();
      const saved = (await fs.writeFile({ path: filename, data: text, directory: 'CACHE', encoding: 'utf8' })) as { uri: string };
      await sh.share({ title: filename, files: [saved.uri] });
    } catch (err) {
      // Closing the share sheet without choosing counts as an error on some phones; only real failures are shown.
      if (!/cancel/i.test(String(err))) setError('The file could not be shared. Try again.');
    }
    setBusy(false);
  };
  return (
    <span className="inline-flex flex-col gap-1">
      <a className={className} href={href} download onClick={share} aria-busy={busy}>{busy ? 'Preparing…' : label}</a>
      {error && <span role="alert" className="text-xs text-bad">{error}</span>}
    </span>
  );
}

'use client';

import { useEffect } from 'react';
import { plugin, type Listener } from '@/lib/native';

/**
 * In the Android app, the phone's back button goes to the previous page, and only closes the app from Home or the start
 * screen (or when there's nowhere to go back to). On the website it does nothing.
 *
 * The bridge's addListener returns the listener directly on some app builds and a promise of it on others, so both are
 * handled; any failure here leaves the phone's default back behaviour rather than breaking the page.
 */
export function NativeBack() {
  useEffect(() => {
    let handle: Listener | undefined;
    let gone = false;
    try {
      const App = plugin('App');
      if (typeof App?.addListener !== 'function') return;
      const onBack = (e: { canGoBack?: boolean }) => {
        try {
          const home = ['/dashboard', '/app'].includes(window.location.pathname);
          if (home || e?.canGoBack === false) void Promise.resolve(App.exitApp?.()).catch(() => {});
          else window.history.back();
        } catch { /* ignore */ }
      };
      const res = App.addListener('backButton', onBack as never) as unknown;
      Promise.resolve(res)
        .then((h) => {
          handle = h as Listener;
          if (gone) void Promise.resolve(handle?.remove?.()).catch(() => {});
        })
        .catch(() => {});
    } catch { /* ignore: keep the default back button */ }
    return () => {
      gone = true;
      try { void Promise.resolve(handle?.remove?.()).catch(() => {}); } catch { /* ignore */ }
    };
  }, []);
  return null;
}

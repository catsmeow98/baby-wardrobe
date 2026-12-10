'use client';

import { useEffect } from 'react';
import { plugin, type Listener } from '@/lib/native';

/**
 * In the Android app, the phone's back button goes to the previous page, and only closes the app from Home or the start
 * screen (or when there's nowhere to go back to). On the website it does nothing.
 */
export function NativeBack() {
  useEffect(() => {
    const App = plugin('App');
    if (!App?.addListener) return;
    let handle: Listener | undefined;
    App.addListener('backButton', ((e: { canGoBack: boolean }) => {
      const home = ['/dashboard', '/app'].includes(window.location.pathname);
      if (home || !e.canGoBack) void App.exitApp?.();
      else window.history.back();
    }) as never).then((h) => { handle = h as Listener; }).catch(() => {});
    return () => { void handle?.remove(); };
  }, []);
  return null;
}

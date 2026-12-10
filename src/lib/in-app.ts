import { headers } from 'next/headers';

/** The Android app adds this to its user agent (appendUserAgent in mobile/capacitor.config.json). */
export const APP_TAG = 'OneSizeAheadApp';

/** Whether this request comes from inside the app, so pages can leave out website-only links (and, later, web prices). */
export async function inApp(): Promise<boolean> {
  return ((await headers()).get('user-agent') ?? '').includes(APP_TAG);
}

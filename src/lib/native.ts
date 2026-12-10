/**
 * The Android app's native bridge (Capacitor), when the site is running inside the app. Plugins are reached through the
 * bridge the app injects into the page, so the website needs no Capacitor packages of its own.
 */
type Listener = { remove: () => Promise<void> };
type Plugin = Record<string, (opts?: unknown, cb?: (data: never) => void) => Promise<unknown>>;
interface Bridge { isNativePlatform?: () => boolean; Plugins?: Record<string, Plugin | undefined> }

const bridge = (): Bridge | undefined => (typeof window === 'undefined' ? undefined : (window as unknown as { Capacitor?: Bridge }).Capacitor);

/** True inside the Android app. */
export const isNative = (): boolean => Boolean(bridge()?.isNativePlatform?.());

/** A native plugin by name (App, Filesystem, Share), or undefined on the website or an app build without it. */
export const plugin = (name: string): Plugin | undefined => (isNative() ? bridge()?.Plugins?.[name] : undefined);

export type { Listener };

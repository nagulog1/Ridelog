/* Bits that only matter inside the Android app (a Capacitor shell around this same site). On the web every
   export here is a no-op, so the browser build behaves exactly as before.

   In the app, GPS goes through a background location service: Android shows a "Recording your ride"
   notification and keeps sending fixes with the screen off or another app open, which a browser tab can't do. */
import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle } from '@capacitor/core';
import type { BackgroundGeolocationPlugin } from '@capacitor-community/background-geolocation';

export const isNativeApp = Capacitor.isNativePlatform();

export type Fix = { lat: number; lng: number; t: number; speed: number | null; acc: number };
export type GeoError = 'denied' | 'unavailable' | 'timeout';

const BackgroundGeolocation = isNativeApp ? registerPlugin<BackgroundGeolocationPlugin>('BackgroundGeolocation') : null;

/** Starts GPS and returns a stop function. Uses the background service in the app, watchPosition on the web. */
export function watchFixes(onFix: (f: Fix) => void, onError: (e: GeoError) => void): () => void {
  if (BackgroundGeolocation) {
    let id: string | null = null, stopped = false;
    BackgroundGeolocation.addWatcher({
      backgroundTitle: 'Recording your ride',
      backgroundMessage: 'RideLog keeps tracking with the screen off. Tap to open, hold Stop to finish.',
      requestPermissions: true,
      stale: false,
      distanceFilter: 0,
    }, (loc, err) => {
      if (err) { onError(err.code === 'NOT_AUTHORIZED' ? 'denied' : 'unavailable'); return }
      if (loc) onFix({ lat: loc.latitude, lng: loc.longitude, t: loc.time ?? Date.now(), speed: loc.speed, acc: loc.accuracy });
    }).then(w => { id = w; if (stopped) BackgroundGeolocation.removeWatcher({ id: w }) }).catch(() => onError('unavailable'));
    return () => { stopped = true; if (id) BackgroundGeolocation.removeWatcher({ id }) };
  }
  const w = navigator.geolocation.watchPosition(pos => {
    const c = pos.coords;
    onFix({ lat: c.latitude, lng: c.longitude, t: pos.timestamp, speed: c.speed, acc: c.accuracy });
  }, err => onError(err.code === 1 ? 'denied' : err.code === 3 ? 'timeout' : 'unavailable'),
  { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
  return () => navigator.geolocation.clearWatch(w);
}

/** Asks for location once, for the app's welcome screen. True when a fix comes back. In the app the WebView
    request raises Android's own permission prompt; "all the time" is asked again when the first ride starts. */
export function askLocation(): Promise<boolean> {
  if (!('geolocation' in navigator)) return Promise.resolve(false);
  return new Promise(ok => navigator.geolocation.getCurrentPosition(() => ok(true), e => ok(e.code !== 1), { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }));
}
/** Opens RideLog's page in Android settings, where location can be set to "Allow all the time". */
export const openLocationSettings = () => { BackgroundGeolocation?.openSettings().catch(() => { /* older shell */ }) };

/* App chrome: mark <html> so CSS can make room for the status bar, and keep the status bar icons readable
   when the theme flips between light and dark. */
if (isNativeApp && typeof document !== 'undefined') {
  const html = document.documentElement;
  html.classList.add('native');
  const sync = () => { SystemBars.setStyle({ style: html.dataset.theme === 'light' ? SystemBarsStyle.Light : SystemBarsStyle.Dark }).catch(() => { /* older shell */ }) };
  sync();
  new MutationObserver(sync).observe(html, { attributes: true, attributeFilter: ['data-theme'] });
}

/* Share cards in the app. A WebView ignores <a download> and has no Web Share, so the app's own RideLogMedia
   plugin (android/.../MediaPlugin.java) saves the PNG to Pictures/RideLog or opens Android's share sheet.
   An app installed before the plugin existed doesn't have it: `appTooOld` lets the page say to update. */
type MediaPlugin = {
  save(o: { data: string; name: string }): Promise<{ uri: string }>;
  share(o: { data: string; name: string; title: string }): Promise<void>;
};
const media = isNativeApp && Capacitor.isPluginAvailable('RideLogMedia') ? registerPlugin<MediaPlugin>('RideLogMedia') : null;
export const appTooOld = isNativeApp && !media;
export const APP_DOWNLOAD = 'https://github.com/nagulog1/ridelog/releases/latest';

const base64 = (b: Blob) => new Promise<string>((ok, bad) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1] ?? '');
  r.onerror = () => bad(r.error);
  r.readAsDataURL(b);
});
export const nativeImage = media && {
  save: async (b: Blob, name: string) => { await media.save({ data: await base64(b), name }) },
  share: async (b: Blob, name: string, title: string) => { await media.share({ data: await base64(b), name, title }) },
};

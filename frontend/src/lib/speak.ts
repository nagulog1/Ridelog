/* Spoken directions. In the Android app this uses the phone's own text-to-speech engine (a WebView has no
   speechSynthesis), so prompts keep coming with the screen off. In a browser it uses the Web Speech API. */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { useSyncExternalStore } from 'react';

type TTS = { speak(o: { text: string; lang?: string; rate?: number; volume?: number; category?: string; queueStrategy?: number }): Promise<void>; stop(): Promise<void> };
const native = Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('TextToSpeech') ? registerPlugin<TTS>('TextToSpeech') : null;
const web = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;

/** True when this device can talk at all (an app installed before voice was added can't). */
export const canSpeak = !!(native || web);

const KEY = 'ridelog.voice';
let on = true;
try { on = localStorage.getItem(KEY) !== 'off' } catch { /* private mode */ }
const subs = new Set<() => void>();
export const voiceOn = () => on;
export function setVoice(v: boolean) {
  on = v; try { localStorage.setItem(KEY, v ? 'on' : 'off') } catch { /* private mode */ }
  if (!v) hush();
  subs.forEach(f => f());
}
export const useVoice = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, voiceOn, () => true);

const lang = () => (typeof navigator !== 'undefined' && navigator.language?.startsWith('en') ? navigator.language : 'en-GB');

/** Mobile browsers only speak after a tap has spoken once, so the Start tap calls this. */
export function unlockVoice() {
  if (native || !web) return;
  try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; web.speak(u) } catch { /* ignore */ }
}

/** Says `text` now, cutting off anything still being said (an old prompt is never worth finishing). */
export function speak(text: string) {
  if (!on || !text) return;
  if (native) { native.speak({ text, lang: lang(), rate: 1.0, volume: 1.0, category: 'playback', queueStrategy: 0 }).catch(() => { /* engine busy */ }); return }
  if (!web) return;
  try {
    web.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = lang(); u.rate = 1.02;
    const v = web.getVoices().find(v => v.lang === u.lang && v.localService) ?? web.getVoices().find(v => v.lang.startsWith('en') && v.localService);
    if (v) u.voice = v;
    web.speak(u);
  } catch { /* no voice */ }
}
export function hush() { try { native?.stop(); web?.cancel() } catch { /* ignore */ } }

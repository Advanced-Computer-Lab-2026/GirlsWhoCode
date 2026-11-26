import { useSyncExternalStore } from 'react';
const media = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
let preference = false;
try { preference = localStorage.getItem('winter-reduce-motion') === 'true'; } catch { /* storage unavailable */ }
const listeners = new Set();
const notify = () => listeners.forEach(fn => fn());
function subscribe(fn) { listeners.add(fn); media?.addEventListener?.('change', fn); return () => { listeners.delete(fn); media?.removeEventListener?.('change', fn); }; }
function getSnapshot() { return Boolean(media?.matches || preference); }
function setPaused(value) { preference = value; try { localStorage.setItem('winter-reduce-motion', String(value)); } catch { /* optional preference */ } notify(); }
export function useWinterMotion() { return [useSyncExternalStore(subscribe, getSnapshot, () => false), setPaused]; }

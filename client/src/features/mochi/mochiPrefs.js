import { useSyncExternalStore } from 'react';

// Persistent "mute Mochi's unsolicited dialogue" preference (per browser).
const KEY = 'mochi:muted';
const listeners = new Set();

function read() {
  try { return window.localStorage.getItem(KEY) === 'true'; } catch { return false; }
}
let muted = typeof window === 'undefined' ? false : read();

export function isMochiMuted() { return muted; }

export function setMochiMuted(value) {
  muted = Boolean(value);
  try { window.localStorage.setItem(KEY, String(muted)); } catch { /* storage unavailable */ }
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useMochiMuted() {
  return useSyncExternalStore(subscribe, isMochiMuted, () => false);
}

// First-visit page introductions, remembered per account so they are not repeated.
const SEEN_KEY = 'mochi:introduced';
export function hasIntroduced(account, page) {
  try { return JSON.parse(window.localStorage.getItem(SEEN_KEY) || '{}')[`${account}|${page}`] === true; } catch { return true; }
}
export function markIntroduced(account, page) {
  try {
    const seen = JSON.parse(window.localStorage.getItem(SEEN_KEY) || '{}');
    seen[`${account}|${page}`] = true;
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
  } catch { /* storage unavailable */ }
}

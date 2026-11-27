import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { listNotifications } from '../../api/notifications.js';

export function useNewNotificationAlerts(account, navigate) {
  const key = `acl:notification-muted:${account ?? ''}`;
  const [muted, setMuted] = useState(true);
  const context = useRef(null);
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  useEffect(() => {
    try { setMuted(localStorage.getItem(key) === '1'); } catch { setMuted(true); }
  }, [key]);
  const mute = useRef(muted);
  mute.current = muted;
  function toggleSound() {
    const next = !mute.current;
    setMuted(next);
    try { localStorage.setItem(key, next ? '1' : '0'); } catch { /* preference stays in memory */ }
  }
  useEffect(() => {
    if (!account) return;
    const controller = new AbortController();
    let baseline = null, running = false;
    function unlock() {
      if (mute.current) return;
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      try { context.current ??= new Audio(); context.current.resume().catch(() => {}); } catch { /* audio unavailable */ }
    }
    function chime() {
      const ctx = context.current;
      if (mute.current || !ctx || ctx.state !== 'running') return;
      try {
        [523.25, 659.25].forEach((hz, i) => {
          const tone = ctx.createOscillator(), gain = ctx.createGain(), start = ctx.currentTime + i * .13;
          tone.type = 'sine'; tone.frequency.value = hz;
          gain.gain.setValueAtTime(0.001, start); gain.gain.exponentialRampToValueAtTime(.065, start + .03); gain.gain.exponentialRampToValueAtTime(.001, start + .38);
          tone.connect(gain); gain.connect(ctx.destination); tone.start(start); tone.stop(start + .4);
        });
      } catch { /* sound must never interrupt a notification */ }
    }
    async function poll() {
      if (running || controller.signal.aborted) return;
      running = true;
      try {
        const first = await listNotifications({pageSize:100,signal:controller.signal});
        if (controller.signal.aborted) return;
        const rows = first.data ?? [];
        const newest = rows[0];
        if (baseline === null) { baseline = newest?.id ?? ''; return; }
        if (!newest || newest.id === baseline) return;
        let fresh = [], found = baseline === '';
        for (let page = 1; page <= Math.max(1, first.meta?.totalPages ?? 1); page++) {
          const data = page === 1 ? rows : (await listNotifications({page,pageSize:100,signal:controller.signal})).data ?? [];
          const index = data.findIndex(item => item.id === baseline);
          fresh.push(...(index >= 0 ? data.slice(0,index) : data));
          if (index >= 0) { found = true; break; }
        }
        if (controller.signal.aborted) return;
        baseline = newest.id;
        if (!found) return; // lost baseline: do not replay historical notifications
        fresh = [...new Map(fresh.map(item => [item.id,item])).values()].filter(item => !item.isRead);
        if (fresh.length) {
          toast(fresh.length === 1 ? fresh[0].message : `${fresh.length} new notifications`, { action: { label:'View', onClick: () => navigateRef.current('/notifications') } });
          chime();
        }
      } catch { /* persistent inbox remains available */ } finally { running = false; }
    }
    function visible() { if (!document.hidden) poll(); }
    document.addEventListener('pointerdown', unlock);
    document.addEventListener('keydown', unlock);
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('notifications:updated', poll);
    const timer = window.setInterval(poll, 30000);
    poll();
    return () => {
      controller.abort(); window.clearInterval(timer);
      document.removeEventListener('pointerdown', unlock); document.removeEventListener('keydown', unlock); document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('notifications:updated', poll);
      context.current?.close().catch(() => {}); context.current = null;
    };
  }, [account]);
  return [muted, toggleSound];
}

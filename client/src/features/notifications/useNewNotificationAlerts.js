import { createElement, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Bell } from 'lucide-react';
import { listNotifications } from '../../api/notifications.js';
import { playNotificationSound } from './notificationSound.js';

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
      if (mute.current) return;
      playNotificationSound();
    }
    async function poll() {
      if (running || controller.signal.aborted || document.hidden) return;
      running = true;
      try {
        const probe = await listNotifications({pageSize:1,signal:controller.signal});
        if (controller.signal.aborted) return;
        const latest = probe.data?.[0];
        if (baseline === null) { baseline = latest?.id ?? ''; return; }
        if (!latest || latest.id === baseline) return;
        // Fetch full pages only when the newest notification changes.
        const first = await listNotifications({pageSize:100,signal:controller.signal});
        if (controller.signal.aborted) return;
        const rows = first.data ?? [];
        const newest = rows[0];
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
          const message = fresh.length === 1 ? fresh[0].message : `${fresh.length} new notifications`;
          const toastId = toast(createElement('button', {
            type: 'button',
            style: { display: 'flex', alignItems: 'center', gap: '12px', width: '100%', textAlign: 'left' },
            className: 'block w-full cursor-pointer text-left after:absolute after:inset-0 after:rounded-[inherit] after:content-[""] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2',
            'aria-label': `Open notifications: ${message}`,
            onClick: () => { toast.dismiss(toastId); navigateRef.current('/notifications'); },
          }, createElement('span', {
            style: { display: 'inline-flex', flex: '0 0 24px', alignItems: 'center', justifyContent: 'center', color: 'var(--sonner-text, currentColor)' },
            'aria-hidden': true,
          }, createElement(Bell, { size: 22, style: { display: 'block', width: '22px', height: '22px', visibility: 'visible', opacity: 1 } })),
          createElement('span', { style: { flex: '1 1 0', minWidth: 0 } }, message)), { action: undefined, classNames: { toast: 'cn-toast cursor-pointer', content: 'w-full', title: 'w-full', closeButton: 'z-10' } });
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

import { CalendarSync, Link2Off, ShieldCheck, ExternalLink, ChevronDown, AlertCircle, LoaderCircle } from 'lucide-react';
import { Button } from '../ui/button.jsx';

export function GoogleCalendarMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="2" y="3" width="20" height="19" rx="3" fill="var(--guc-schedule-google-blue)" />
      <path d="M2 9V6a3 3 0 013-3h14a3 3 0 013 3v3z" fill="var(--guc-schedule-google-blue)" />
      <path d="M2 9h5v13H5a3 3 0 01-3-3z" fill="var(--guc-schedule-google-green)" />
      <path d="M7 19h15a3 3 0 01-3 3H7z" fill="var(--guc-schedule-google-yellow)" />
      <path d="M19 3a3 3 0 013 3v3h-4V3z" fill="var(--guc-schedule-google-red)" />
      <rect x="6" y="8" width="13" height="11" rx="1.5" fill="var(--guc-schedule-google-paper)" />
      <text x="12.5" y="16.1" textAnchor="middle" fontSize="8.3" fontFamily="Arial, sans-serif" fontWeight="bold" fill="var(--guc-schedule-google-ink)">31</text>
    </svg>
  );
}

/** Pure presentation for the shared Google connection control.
 * No network calls or OAuth logic; the owning feature supplies callbacks.
 */
export function GoogleCalendarConnectionMenu({
  wrapperRef, triggerRef, open, onToggle, connection, loading, statusError,
  onRetry, processed, connected, reauth, busy, termId,
  onConnect, onSync, onDisconnect, notice, error,
}) {
  return (
      <div className="relative print:hidden" ref={wrapperRef}>
        <button ref={triggerRef} type="button" onClick={onToggle}
          aria-expanded={open} aria-controls="student-google-calendar-menu"
          className="inline-flex min-h-10 items-center gap-2.5 rounded-xl border border-[color:var(--guc-schedule-control-border)] bg-card px-3 py-2 text-left text-[color:var(--guc-schedule-ink)] shadow-[var(--guc-schedule-shadow-control)] transition hover:border-[color:var(--guc-schedule-hover-border)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--guc-schedule-focus)]">
          <GoogleCalendarMark />
          <span className="flex flex-col gap-0.5"><span className="text-xs font-semibold leading-tight">Google Calendar</span>
            <span className="flex items-center gap-1 text-[10px] text-[color:var(--guc-schedule-muted)]"><span className={`size-1.5 rounded-full ${connected && !reauth ? 'bg-[color:var(--guc-schedule-success)]' : 'bg-[color:var(--guc-schedule-neutral-dot)]'}`} />{loading ? 'Checking…' : statusError ? 'Status unavailable' : connected && !reauth ? 'Connected' : reauth ? 'Reconnect needed' : 'Not connected'}</span></span>
          <ChevronDown className={`ml-1 size-4 text-[color:var(--guc-schedule-muted)] transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && <div id="student-google-calendar-menu" role="region" aria-label="Google Calendar connection controls" className="absolute top-[calc(100%+9px)] right-0 z-50 w-[min(360px,calc(100vw-40px))] rounded-xl border border-[color:var(--guc-schedule-line)] bg-card p-4 text-[color:var(--guc-schedule-ink)] shadow-[var(--guc-schedule-shadow-menu)]">
          <div className="flex items-center gap-2"><GoogleCalendarMark /><h2 className="text-sm font-semibold">Google Calendar</h2></div>
          <p className="mt-2 text-sm text-[color:var(--guc-schedule-muted)]">{loading ? 'Checking whether Google Calendar is connected…' : statusError ? 'We could not verify your connection. Try checking again.' : connected && !reauth ? 'Your Google account is connected to ACL. You can sync classes from a processed timetable.' : reauth ? 'Google Calendar needs a fresh authorization before you can sync.' : 'Connect a Google account to sync your processed timetable.'}</p>
          {!processed && <p className="mt-2 text-xs font-medium text-[color:var(--guc-schedule-muted)]">Sync is available only for a processed schedule. You can still check or disconnect your Google account.</p>}
          {statusError && <div className="mt-3 space-y-2 rounded-lg border border-[color:var(--guc-schedule-error-border)] bg-[color:var(--guc-schedule-error-bg)] p-3">
            <p role="alert" className="text-xs text-[color:var(--guc-schedule-error-text)]">Couldn't check Google Calendar status. {statusError}</p>
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>Retry connection check</Button>
          </div>}
          {loading && <p role="status" className="mt-3 flex items-center gap-2 text-xs text-[color:var(--guc-schedule-muted)]"><LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Checking your Google Calendar connection…</p>}
          {busy && <p role="status" className="mt-3 flex items-center gap-2 text-xs font-medium text-[color:var(--guc-schedule-control-accent)]"><LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> {busy === 'connect' ? 'Opening Google authorization…' : busy === 'sync' ? 'Synchronizing classes…' : busy === 'disconnect' ? 'Disconnecting…' : 'Verifying connection status…'}</p>}
          {!statusError && !loading && connection?.available===false && <p role="status" className="mt-3 rounded-lg bg-[color:var(--guc-schedule-warning-bg)] p-3 text-xs text-[color:var(--guc-schedule-warning-text)]">Calendar integration isn't configured on the server.</p>}
          {!statusError && !loading && connection?.available && (!connected || reauth) && <Button type="button" className="mt-4 w-full gap-2" disabled={Boolean(busy)} onClick={onConnect}><ExternalLink className="size-4"/>{busy==='connect'?'Opening Google…':reauth?'Reconnect Google account':'Connect Google account'}</Button>}
          {!statusError && !loading && connected && !reauth && <>
            <Button type="button" className="mt-4 w-full gap-2" disabled={Boolean(busy) || !termId || !processed} onClick={onSync}><CalendarSync className="size-4"/>{busy==='sync'||busy==='verify'?'Working…':'Sync this schedule'}</Button>
            {connection?.lastSyncedAt && <p className="mt-2 text-xs text-[color:var(--guc-schedule-muted)]">Last synced: {new Date(connection.lastSyncedAt).toLocaleString()}</p>}
            <button type="button" disabled={Boolean(busy)} onClick={onDisconnect} className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[color:var(--guc-schedule-muted)] underline-offset-2 hover:underline disabled:opacity-40"><Link2Off className="size-3.5"/> Disconnect account</button>
            <p className="mt-2 text-xs text-[color:var(--guc-schedule-muted)]">Disconnecting does not delete previously synced events.</p>
          </>}
          {notice && <p role="status" className="mt-3 rounded-lg bg-[color:var(--guc-schedule-success-bg)] p-2.5 text-xs text-[color:var(--guc-schedule-success-text)]">{notice}</p>}
          {error && <p role="alert" className="mt-3 rounded-lg bg-[color:var(--guc-schedule-error-bg)] p-2.5 text-xs text-[color:var(--guc-schedule-error-text)]"><AlertCircle className="mr-1 inline size-3.5"/>{error}</p>}
          <p className="mt-4 border-t border-[color:var(--guc-schedule-divider)] pt-3 text-xs text-[color:var(--guc-schedule-muted)]"><ShieldCheck className="mr-1 inline size-3.5"/> Google handles sign-in. ACL never asks for your Google password.</p>
        </div>}
      </div>
    );
}

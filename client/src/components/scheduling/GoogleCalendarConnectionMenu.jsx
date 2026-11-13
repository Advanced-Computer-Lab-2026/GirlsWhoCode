import { CalendarSync, Link2Off, ShieldCheck, ExternalLink, ChevronDown, AlertCircle, LoaderCircle } from 'lucide-react';
import { Button } from '../ui/button.jsx';

export function GoogleCalendarMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="2" y="3" width="20" height="19" rx="3" fill="#4285f4" />
      <path d="M2 9V6a3 3 0 013-3h14a3 3 0 013 3v3z" fill="#4285f4" />
      <path d="M2 9h5v13H5a3 3 0 01-3-3z" fill="#34a853" />
      <path d="M7 19h15a3 3 0 01-3 3H7z" fill="#fbbc04" />
      <path d="M19 3a3 3 0 013 3v3h-4V3z" fill="#ea4335" />
      <rect x="6" y="8" width="13" height="11" rx="1.5" fill="#fff" />
      <text x="12.5" y="16.1" textAnchor="middle" fontSize="8.3" fontFamily="Arial, sans-serif" fontWeight="bold" fill="#3764a8">31</text>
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
          className="inline-flex min-h-10 items-center gap-2.5 rounded-xl border border-[#cbd9e7] bg-white px-3 py-2 text-left text-[#2a4663] shadow-[0_1px_3px_rgba(28,54,78,0.04)] transition hover:border-[#8aa5c0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ee8330]">
          <GoogleCalendarMark />
          <span className="flex flex-col gap-0.5"><span className="text-xs font-semibold leading-tight">Google Calendar</span>
            <span className="flex items-center gap-1 text-[10px] text-[#536a80]"><span className={`size-1.5 rounded-full ${connected && !reauth ? 'bg-[#2aa46c]' : 'bg-[#a4b1be]'}`} />{loading ? 'Checking…' : statusError ? 'Status unavailable' : connected && !reauth ? 'Connected' : reauth ? 'Reconnect needed' : 'Not connected'}</span></span>
          <ChevronDown className={`ml-1 size-4 text-[#536a80] transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && <div id="student-google-calendar-menu" role="region" aria-label="Google Calendar connection controls" className="absolute top-[calc(100%+9px)] right-0 z-50 w-[min(360px,calc(100vw-40px))] rounded-xl border border-[#d9e3ec] bg-white p-4 text-[#293f58] shadow-[0_16px_42px_rgba(26,54,79,0.18)]">
          <div className="flex items-center gap-2"><GoogleCalendarMark /><h2 className="text-sm font-semibold">Google Calendar</h2></div>
          <p className="mt-2 text-sm text-[#536a80]">{loading ? 'Checking whether Google Calendar is connected…' : statusError ? 'We could not verify your connection. Try checking again.' : connected && !reauth ? 'Your Google account is connected to ACL. You can sync classes from a processed timetable.' : reauth ? 'Google Calendar needs a fresh authorization before you can sync.' : 'Connect a Google account to sync your processed timetable.'}</p>
          {!processed && <p className="mt-2 text-xs font-medium text-[#536a80]">Sync is available only for a processed schedule. You can still check or disconnect your Google account.</p>}
          {statusError && <div className="mt-3 space-y-2 rounded-lg border border-red-200 bg-red-50 p-3">
            <p role="alert" className="text-xs text-red-700">Couldn't check Google Calendar status. {statusError}</p>
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>Retry connection check</Button>
          </div>}
          {loading && <p role="status" className="mt-3 flex items-center gap-2 text-xs text-[#536a80]"><LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Checking your Google Calendar connection…</p>}
          {busy && <p role="status" className="mt-3 flex items-center gap-2 text-xs font-medium text-[#365b7e]"><LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> {busy === 'connect' ? 'Opening Google authorization…' : busy === 'sync' ? 'Synchronizing classes…' : busy === 'disconnect' ? 'Disconnecting…' : 'Verifying connection status…'}</p>}
          {!statusError && !loading && connection?.available===false && <p role="status" className="mt-3 rounded-lg bg-[#fff4e5] p-3 text-xs text-[#8d5c28]">Calendar integration isn't configured on the server.</p>}
          {!statusError && !loading && connection?.available && (!connected || reauth) && <Button type="button" className="mt-4 w-full gap-2" disabled={Boolean(busy)} onClick={onConnect}><ExternalLink className="size-4"/>{busy==='connect'?'Opening Google…':reauth?'Reconnect Google account':'Connect Google account'}</Button>}
          {!statusError && !loading && connected && !reauth && <>
            <Button type="button" className="mt-4 w-full gap-2" disabled={Boolean(busy) || !termId || !processed} onClick={onSync}><CalendarSync className="size-4"/>{busy==='sync'||busy==='verify'?'Working…':'Sync this schedule'}</Button>
            {connection?.lastSyncedAt && <p className="mt-2 text-xs text-[#536a80]">Last synced: {new Date(connection.lastSyncedAt).toLocaleString()}</p>}
            <button type="button" disabled={Boolean(busy)} onClick={onDisconnect} className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#5f748a] underline-offset-2 hover:underline disabled:opacity-40"><Link2Off className="size-3.5"/> Disconnect account</button>
            <p className="mt-2 text-xs text-[#536a80]">Disconnecting does not delete previously synced events.</p>
          </>}
          {notice && <p role="status" className="mt-3 rounded-lg bg-[#e8f7ee] p-2.5 text-xs text-[#176448]">{notice}</p>}
          {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-2.5 text-xs text-red-700"><AlertCircle className="mr-1 inline size-3.5"/>{error}</p>}
          <p className="mt-4 border-t border-[#e8edf3] pt-3 text-xs text-[#536a80]"><ShieldCheck className="mr-1 inline size-3.5"/> Google handles sign-in. ACL never asks for your Google password.</p>
        </div>}
      </div>
    );
}

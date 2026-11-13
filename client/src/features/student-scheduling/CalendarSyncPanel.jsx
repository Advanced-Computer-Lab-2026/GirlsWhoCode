import { useEffect, useRef, useState } from 'react';
import { CalendarCheck2, CalendarSync, Link2Off, ShieldCheck, ExternalLink } from 'lucide-react';
import { Button } from '../../components/ui/button.jsx';
import { GoogleCalendarMark, GoogleCalendarConnectionMenu } from '../../components/scheduling/GoogleCalendarConnectionMenu.jsx';
import { describeStudentError, describeStudentWriteError } from './studentScheduleErrors.js';
import {
  readCalendarConnection, startGoogleConnection,
  synchronizeCalendar, disconnectGoogleCalendar,
} from '../../api/calendarIntegration.js';

const RETURN_MESSAGES = {
  connected: 'Google Calendar connected. Choose Sync schedule to add your weekly classes.',
  OAUTH_STATE_INVALID: 'The connection request expired. Please try connecting again.',
  OAUTH_NOT_COMPLETED: 'Google Calendar connection was cancelled.',
  OAUTH_SCOPE_MISSING: 'Calendar event access is required to synchronize classes.',
  OAUTH_REFRESH_TOKEN_MISSING: 'Google did not grant offline access. Revoke the previous app permission in Google and try again.',
  CONNECT_FAILED: 'Connection failed. Check your Google account permission and try again.',
};


export function CalendarSyncPanel({ termId, schedule, callbackResult, variant = 'card' }) {
  const [connection, setConnection] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusError, setStatusError] = useState('');
  const [statusRetry, setStatusRetry] = useState(0);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState(RETURN_MESSAGES[callbackResult] || '');
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setStatusError('');
    readCalendarConnection({ signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) { setConnection(data); setStatusError(''); }
    }).catch(err => {
      if (!controller.signal.aborted) {
        setConnection(null); // Unknown is NOT the same as disconnected.
        setStatusError(describeStudentError(err, 'connection check'));
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [statusRetry]);

  async function refreshConnection() {
    try {
      const updated = await readCalendarConnection();
      setConnection(updated);
      setStatusError('');
      return updated;
    } catch (err) {
      setConnection(null);
      setStatusError(describeStudentError(err, 'connection check'));
      return null;
    }
  }

  useEffect(() => { if (variant === 'header' && callbackResult) setOpen(true); }, [variant,callbackResult]);

  useEffect(() => {
    if (variant !== 'header' || !open) return undefined;
    function onPointerDown(event) { if (!wrapperRef.current?.contains(event.target)) setOpen(false); }
    function onKeyDown(event) { if (event.key === 'Escape') { setOpen(false); triggerRef.current?.focus(); } }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('pointerdown', onPointerDown); document.removeEventListener('keydown', onKeyDown); };
  }, [open, variant]);

  // A browser Back navigation from Google's authorization page must not leave a stuck Connecting label.
  useEffect(() => {
    function onReturn() { setBusy(current => current === 'connect' ? '' : current); }
    window.addEventListener('pageshow', onReturn);
    window.addEventListener('focus', onReturn);
    return () => { window.removeEventListener('pageshow', onReturn); window.removeEventListener('focus', onReturn); };
  }, []);

  async function doConnect() {
    setError(''); setNotice(''); setBusy('connect');
    try {
      const url = await startGoogleConnection();
      // The destination comes from our authenticated backend, not user input.
      const destination = new URL(url);
      if (destination.origin !== 'https://accounts.google.com' || destination.pathname !== '/o/oauth2/v2/auth') {
        throw new Error('Google authorization address is invalid.');
      }
      window.location.assign(url);
    } catch (err) { setError(describeStudentError(err, 'Google connection')); setBusy(''); }
  }

  async function doSync() {
    setError(''); setNotice(''); setBusy('sync');
    try {
      const result = await synchronizeCalendar(termId);
      setNotice(`${result.eventsSynced} recurring class ${result.eventsSynced === 1 ? 'event' : 'events'} synchronized in Google Calendar${result.eventsRemoved ? `; ${result.eventsRemoved} outdated events removed` : ''}.`);
      await refreshConnection(); // Sync succeeded even if this separate status refresh fails.
    } catch (err) {
      setError(describeStudentWriteError(err, 'Google Calendar sync'));
      await refreshConnection();
    } finally { setBusy(''); }
  }

  async function doDisconnect() {
    if (!window.confirm('Disconnect Google Calendar? Already-synced events will remain on your calendar.')) return;
    setError(''); setNotice(''); setBusy('disconnect');
    try {
      const result = await disconnectGoogleCalendar();
      setConnection({ available: true, connected: false });
      setNotice(result.message || 'Google Calendar disconnected. Previously synced events remain in Google Calendar.');
      await refreshConnection();
    } catch (err) {
      setError(describeStudentWriteError(err, 'Google Calendar disconnect'));
      await refreshConnection();
    }
    finally { setBusy(''); }
  }

  const processed = schedule?.state === 'PROCESSED';
  const connected = !statusError && connection?.connected;
  const reauth = connection?.connectionStatus === 'REAUTH_REQUIRED';
  if (variant === 'header') {
    return <GoogleCalendarConnectionMenu
      wrapperRef={wrapperRef} triggerRef={triggerRef} open={open}
      onToggle={() => setOpen(value => !value)}
      connection={connection} loading={loading} statusError={statusError}
      onRetry={() => setStatusRetry(value => value + 1)}
      processed={processed} connected={connected} reauth={reauth} busy={busy} termId={termId}
      onConnect={doConnect} onSync={doSync} onDisconnect={doDisconnect}
      notice={notice} error={error}
    />;
  }

  return (
    <section aria-label="Third-party calendar synchronization" className="print:hidden rounded-2xl border border-[#d5e2ee] bg-gradient-to-r from-[#e8f2fd] via-white to-[#f1f7ff] px-5 py-5 shadow-[0_7px_25px_rgba(44,77,112,.06)]">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#d3e8fb] text-[#315c85]">
            <CalendarCheck2 className="size-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#263e57]">Google Calendar</h2>
            <p className="mt-1 max-w-xl text-sm text-[#506c86]">Add your processed lectures, tutorials and labs as weekly events for the teaching period (Cairo time).</p>
            <div className="mt-2 flex items-center gap-2 text-xs text-[#4c6880]">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Google handles sign-in. We never ask for your Google password.
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!statusError && !loading && connection?.available && (!connected || reauth) && (
            <Button type="button" disabled={Boolean(busy)} onClick={doConnect}>
              <ExternalLink className="size-4" aria-hidden="true" />
              {busy === 'connect' ? 'Connecting…' : reauth ? 'Reconnect Google' : 'Connect Google'}
            </Button>
          )}
          {!statusError && !loading && connected && (
            <>
              <Button type="button" disabled={Boolean(busy) || !termId || !processed} onClick={doSync}>
                <CalendarSync className="size-4" aria-hidden="true" />
                {busy === 'sync' ? 'Synchronizing…' : 'Sync schedule'}
              </Button>
              <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={doDisconnect}>
                <Link2Off className="size-4" aria-hidden="true" /> Disconnect
              </Button>
            </>
          )}
        </div>
      </div>
      {loading && <p role="status" className="mt-3 text-sm text-[#5c7185]">Checking calendar connection…</p>}
      {statusError && <div className="mt-3 flex flex-wrap items-center gap-2"><p role="alert" className="text-sm text-red-700">Could not verify Google Calendar status. {statusError}</p><Button type="button" variant="outline" onClick={() => setStatusRetry(value => value + 1)}>Retry</Button></div>}
      {!statusError && !loading && connection?.available === false && (
        <p role="status" className="mt-3 text-sm text-[#835422]">Calendar integration isn't configured yet. An administrator must add the Google OAuth settings on the server.</p>
      )}
      {!loading && connected && !processed && (
        <p role="status" className="mt-3 text-sm text-[#835422]">Only a processed schedule can be synchronized. Select a term with a processed schedule first.</p>
      )}
      {!loading && connected && connection?.lastSyncedAt && (
        <p className="mt-3 text-xs text-[#526c84]">Last synced: {new Date(connection.lastSyncedAt).toLocaleString()} · Use Sync schedule again after a timetable change.</p>
      )}
      {notice && <p role="status" className="mt-3 text-sm font-medium text-[#176854]">{notice}</p>}
      {error && <p role="alert" className="mt-3 text-sm font-medium text-red-700">{error}</p>}
    </section>
  );
}

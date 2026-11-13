import { useEffect, useState } from 'react';
import { CalendarCheck2, CalendarSync, Link2Off, ShieldCheck, ExternalLink } from 'lucide-react';
import { Button } from '../../components/ui/button.jsx';
import {
  readCalendarConnection, startGoogleConnection,
  synchronizeCalendar, disconnectGoogleCalendar,
} from '../../api/calendarIntegration.js';

function serverMessage(error) {
  return error?.response?.data?.error?.message || error?.message || 'Google Calendar could not be reached. Try again.';
}

const RETURN_MESSAGES = {
  connected: 'Google Calendar connected. Choose Sync schedule to add your weekly classes.',
  OAUTH_STATE_INVALID: 'The connection request expired. Please try connecting again.',
  OAUTH_NOT_COMPLETED: 'Google Calendar connection was cancelled.',
  OAUTH_SCOPE_MISSING: 'Calendar event access is required to synchronize classes.',
  OAUTH_REFRESH_TOKEN_MISSING: 'Google did not grant offline access. Revoke the previous app permission in Google and try again.',
  CONNECT_FAILED: 'Connection failed. Check your Google account permission and try again.',
};

export function CalendarSyncPanel({ termId, schedule, callbackResult }) {
  const [connection, setConnection] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState(RETURN_MESSAGES[callbackResult] || '');
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    readCalendarConnection({ signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setConnection(data);
    }).catch((err) => {
      if (!controller.signal.aborted) setError(serverMessage(err));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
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
    } catch (err) { setError(serverMessage(err)); setBusy(''); }
  }

  async function doSync() {
    setError(''); setNotice(''); setBusy('sync');
    try {
      const result = await synchronizeCalendar(termId);
      setNotice(`${result.eventsSynced} recurring class ${result.eventsSynced === 1 ? 'event' : 'events'} synchronized in Google Calendar${result.eventsRemoved ? `; ${result.eventsRemoved} outdated events removed` : ''}.`);
      setConnection(await readCalendarConnection());
    } catch (err) {
      setError(serverMessage(err));
      try { setConnection(await readCalendarConnection()); } catch { /* Keep previous state. */ }
    } finally { setBusy(''); }
  }

  async function doDisconnect() {
    if (!window.confirm('Disconnect Google Calendar? Already-synced events will remain on your calendar.')) return;
    setError(''); setNotice(''); setBusy('disconnect');
    try {
      const result = await disconnectGoogleCalendar();
      setConnection(await readCalendarConnection());
      setNotice(result.message);
    } catch (err) { setError(serverMessage(err)); }
    finally { setBusy(''); }
  }

  const processed = schedule?.state === 'PROCESSED';
  const connected = connection?.connected;
  const reauth = connection?.connectionStatus === 'REAUTH_REQUIRED';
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
          {!loading && connection?.available && (!connected || reauth) && (
            <Button type="button" disabled={Boolean(busy)} onClick={doConnect}>
              <ExternalLink className="size-4" aria-hidden="true" />
              {busy === 'connect' ? 'Connecting…' : reauth ? 'Reconnect Google' : 'Connect Google'}
            </Button>
          )}
          {!loading && connected && (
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
      {!loading && connection?.available === false && (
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

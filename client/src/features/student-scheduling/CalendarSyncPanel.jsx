import { useEffect, useRef, useState } from 'react';
import { CalendarCheck2, CalendarSync, Link2Off, ShieldCheck, ExternalLink, LoaderCircle, AlertCircle, X } from 'lucide-react';
import { Button } from '../../components/ui/button.jsx';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '../../components/ui/alert-dialog.jsx';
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


// A timestamp is the only browser-stored OAuth marker: never keep codes or tokens here.
const PENDING_GOOGLE_OAUTH_KEY = 'acl-google-calendar-authorization-started';
const GOOGLE_OAUTH_MAX_AGE_MS = 10 * 60 * 1000;
function hasPendingGoogleAuthorization() {
  try {
    const started = Number(window.sessionStorage.getItem(PENDING_GOOGLE_OAUTH_KEY));
    return Number.isFinite(started) && started > 0 && Date.now() >= started &&
      Date.now() - started < GOOGLE_OAUTH_MAX_AGE_MS;
  } catch { return false; }
}
function rememberGoogleAuthorization() {
  try { window.sessionStorage.setItem(PENDING_GOOGLE_OAUTH_KEY, String(Date.now())); } catch { /* Storage may be blocked. */ }
}
function forgetGoogleAuthorization() {
  try { window.sessionStorage.removeItem(PENDING_GOOGLE_OAUTH_KEY); } catch { /* Storage may be blocked. */ }
}

export function CalendarSyncPanel({ termId, schedule, callbackResult, variant = 'card' }) {
  const [connection, setConnection] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusError, setStatusError] = useState('');
  const [statusRetry, setStatusRetry] = useState(0);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [feedbackDismissed, setFeedbackDismissed] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);
  const pendingGoogleRef = useRef(hasPendingGoogleAuthorization());

  useEffect(() => {
    const controller = new AbortController();
    const returningFromGoogle = pendingGoogleRef.current;
    setLoading(true);
    setStatusError('');
    readCalendarConnection({ signal: controller.signal }).then(data => {
      if (controller.signal.aborted) return;
      setConnection(data);
      setStatusError('');
      // An OAuth redirect is not proof of connection. Verify with the status API first.
      if (callbackResult === 'connected') {
        if (data?.connected && data?.connectionStatus !== 'REAUTH_REQUIRED') {
          setNotice(RETURN_MESSAGES.connected);
          setError('');
        } else {
          setNotice('');
          setError('Google returned you to ACL, but the connection could not be verified. Check your connection and try again.');
        }
      } else if (callbackResult) {
        setNotice('');
        setError(RETURN_MESSAGES[callbackResult] || RETURN_MESSAGES.CONNECT_FAILED);
      } else if (returningFromGoogle) {
        // Browser Back may restore the page without a callback URL or a React remount.
        if (data?.connected && data?.connectionStatus !== 'REAUTH_REQUIRED') {
          setNotice(RETURN_MESSAGES.connected);
          setError('');
        } else {
          setNotice('');
          setError('Google authorization did not complete. Return to Google, approve calendar access, or try connecting again.');
        }
      }
    }).catch(err => {
      if (controller.signal.aborted) return;
      setConnection(null); // Unknown is NOT the same as disconnected.
      setStatusError(describeStudentError(err, 'connection check'));
      if (callbackResult || returningFromGoogle) {
        setNotice('');
        setError('We could not verify whether Google Calendar connected. Retry the connection check.');
      }
    }).finally(() => {
      if (!controller.signal.aborted) {
        if (callbackResult || returningFromGoogle) {
          pendingGoogleRef.current = false;
          forgetGoogleAuthorization();
        }
        setBusy(current => current === 'verify' ? '' : current);
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, [statusRetry, callbackResult]);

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

  useEffect(() => {
    if (variant !== 'header' || !open) return undefined;
    function onPointerDown(event) { if (!wrapperRef.current?.contains(event.target)) setOpen(false); }
    function onKeyDown(event) { if (event.key === 'Escape') { setOpen(false); triggerRef.current?.focus(); } }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('pointerdown', onPointerDown); document.removeEventListener('keydown', onKeyDown); };
  }, [open, variant]);

  // Back/forward cache restores React state without mounting this component again.
  // Refresh the connection status instead of preserving an obsolete "Not connected" label.
  useEffect(() => {
    let navigatedAway = false;
    function onPageHide() { navigatedAway = true; }
    function onPageShow() {
      if (!navigatedAway) return; // Ignore the first pageshow of a normal page load.
      navigatedAway = false;
      if (pendingGoogleRef.current || hasPendingGoogleAuthorization()) {
        pendingGoogleRef.current = true;
        setFeedbackDismissed(false);
        setBusy('verify');
        setStatusRetry(value => value + 1);
      } else {
        setBusy(current => current === 'connect' ? '' : current);
      }
    }
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    return () => { window.removeEventListener('pagehide', onPageHide); window.removeEventListener('pageshow', onPageShow); };
  }, []);

  async function doConnect() {
    setError(''); setNotice(''); setFeedbackDismissed(false); setOpen(false); setBusy('connect');
    try {
      const url = await startGoogleConnection();
      // The destination comes from our authenticated backend, not user input.
      const destination = new URL(url);
      if (destination.origin !== 'https://accounts.google.com' || destination.pathname !== '/o/oauth2/v2/auth') {
        throw new Error('Google authorization address is invalid.');
      }
      pendingGoogleRef.current = true;
      rememberGoogleAuthorization();
      window.location.assign(url);
    } catch (err) {
      pendingGoogleRef.current = false;
      forgetGoogleAuthorization();
      setError(describeStudentError(err, 'Google connection'));
      setBusy('');
    }
  }

  async function doSync() {
    setError(''); setNotice(''); setFeedbackDismissed(false); setOpen(false); setBusy('sync');
    try {
      const result = await synchronizeCalendar(termId);
      setNotice(`${result.eventsSynced} recurring class ${result.eventsSynced === 1 ? 'event' : 'events'} synchronized in Google Calendar${result.eventsRemoved ? `; ${result.eventsRemoved} outdated events removed` : ''}.`);
      setBusy('verify');
      await refreshConnection(); // Sync succeeded even if this separate status refresh fails.
    } catch (err) {
      setError(describeStudentWriteError(err, 'Google Calendar sync'));
      await refreshConnection();
    } finally { setBusy(''); }
  }

  async function doDisconnect() {
    setConfirmDisconnect(false);
    setError(''); setNotice(''); setFeedbackDismissed(false); setOpen(false); setBusy('disconnect');
    try {
      const result = await disconnectGoogleCalendar();
      setConnection({ available: true, connected: false });
      setNotice(result.message || 'Google Calendar disconnected. Previously synced events remain in Google Calendar.');
      setBusy('verify');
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
  const progressMessage = busy === 'connect' ? 'Opening Google authorization…'
    : busy === 'sync' ? 'Synchronizing your timetable with Google Calendar…'
    : busy === 'disconnect' ? 'Disconnecting Google Calendar…'
    : busy === 'verify' || ((callbackResult || pendingGoogleRef.current) && loading) ? 'Verifying your Google Calendar connection…'
    : '';
  const feedbackMessage = progressMessage || error || notice;
  const feedbackIsError = Boolean(!progressMessage && error);
  if (variant === 'header') {
    return <>
      <GoogleCalendarConnectionMenu
        wrapperRef={wrapperRef} triggerRef={triggerRef} open={open}
        onToggle={() => setOpen(value => !value)}
        connection={connection} loading={loading} statusError={statusError}
        onRetry={() => { setFeedbackDismissed(false); setStatusRetry(value => value + 1); }}
        processed={processed} connected={connected} reauth={reauth} busy={busy} termId={termId}
        onConnect={doConnect} onSync={doSync} onDisconnect={() => setConfirmDisconnect(true)}
        notice={notice} error={error}
      />
      {!feedbackDismissed && feedbackMessage && <div role={feedbackIsError ? 'alert' : 'status'} aria-live={feedbackIsError ? 'assertive' : 'polite'}
        className={`fixed left-1/2 top-5 z-[70] flex w-[min(440px,calc(100vw-2.5rem))] -translate-x-1/2 items-start gap-3 rounded-xl border bg-card p-4 text-sm shadow-[var(--guc-schedule-shadow-toast)] ${feedbackIsError ? 'border-[color:var(--guc-schedule-error-border)] text-[color:var(--guc-schedule-error-text)]' : 'border-[color:var(--guc-schedule-line)] text-[color:var(--guc-schedule-ink)]'}`}>
        {progressMessage ? <LoaderCircle className="mt-0.5 size-5 shrink-0 animate-spin text-[color:var(--guc-schedule-control-accent)]" aria-hidden="true" /> :
          feedbackIsError ? <AlertCircle className="mt-0.5 size-5 shrink-0 text-[color:var(--guc-schedule-error-text)]" aria-hidden="true" /> :
          <CalendarCheck2 className="mt-0.5 size-5 shrink-0 text-[color:var(--guc-schedule-success)]" aria-hidden="true" /> }
        <div className="min-w-0 flex-1"><p className="font-semibold">Google Calendar</p><p className="mt-0.5 leading-relaxed">{feedbackMessage}</p>
          {progressMessage && <div className="mt-2 h-1 overflow-hidden rounded-full bg-[color:var(--guc-schedule-line)]"><div className="h-full w-1/2 animate-pulse rounded-full bg-[color:var(--guc-schedule-control-accent)]" /></div>}
        </div>
        {!progressMessage && <button type="button" onClick={() => setFeedbackDismissed(true)} aria-label="Dismiss Google Calendar notification" className="rounded-md p-1 text-[color:var(--guc-schedule-muted)] hover:bg-[color:var(--guc-schedule-surface-muted)]"><X className="size-4" /></button>}
      </div>}
      <AlertDialog open={confirmDisconnect} onOpenChange={setConfirmDisconnect}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect Google Calendar?</AlertDialogTitle>
            <AlertDialogDescription>ACL will stop accessing your Google Calendar. Classes already synchronized will remain in Google Calendar.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={Boolean(busy)}>Keep connected</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={Boolean(busy)} onClick={doDisconnect}>Disconnect</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>;
  }

  return (
    <section aria-label="Third-party calendar synchronization" className="print:hidden rounded-2xl border border-[color:var(--guc-schedule-line)] bg-gradient-to-r from-[color:var(--guc-schedule-info-bg)] via-card to-[color:var(--guc-schedule-surface-soft)] px-5 py-5 shadow-[var(--guc-schedule-shadow-sync)]">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-[color:var(--guc-schedule-info-strong-bg)] text-[color:var(--guc-schedule-info-text)]">
            <CalendarCheck2 className="size-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[color:var(--guc-schedule-ink)]">Google Calendar</h2>
            <p className="mt-1 max-w-xl text-sm text-[color:var(--guc-schedule-muted)]">Add your processed lectures, tutorials and labs as weekly events for the teaching period (Cairo time).</p>
            <div className="mt-2 flex items-center gap-2 text-xs text-[color:var(--guc-schedule-muted)]">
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
              <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={() => setConfirmDisconnect(true)}>
                <Link2Off className="size-4" aria-hidden="true" /> Disconnect
              </Button>
            </>
          )}
        </div>
      </div>
      {loading && <p role="status" className="mt-3 text-sm text-[color:var(--guc-schedule-muted)]">Checking calendar connection…</p>}
      {statusError && <div className="mt-3 flex flex-wrap items-center gap-2"><p role="alert" className="text-sm text-[color:var(--guc-schedule-error-text)]">Could not verify Google Calendar status. {statusError}</p><Button type="button" variant="outline" onClick={() => setStatusRetry(value => value + 1)}>Retry</Button></div>}
      {!statusError && !loading && connection?.available === false && (
        <p role="status" className="mt-3 text-sm text-[color:var(--guc-schedule-warning-text)]">Calendar integration isn't configured yet. An administrator must add the Google OAuth settings on the server.</p>
      )}
      {!loading && connected && !processed && (
        <p role="status" className="mt-3 text-sm text-[color:var(--guc-schedule-warning-text)]">Only a processed schedule can be synchronized. Select a term with a processed schedule first.</p>
      )}
      {!loading && connected && connection?.lastSyncedAt && (
        <p className="mt-3 text-xs text-[color:var(--guc-schedule-muted)]">Last synced: {new Date(connection.lastSyncedAt).toLocaleString()} · Use Sync schedule again after a timetable change.</p>
      )}
      {notice && <p role="status" className="mt-3 text-sm font-medium text-[color:var(--guc-schedule-success-text)]">{notice}</p>}
      {error && <p role="alert" className="mt-3 text-sm font-medium text-[color:var(--guc-schedule-error-text)]">{error}</p>}
      <AlertDialog open={confirmDisconnect} onOpenChange={setConfirmDisconnect}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Disconnect Google Calendar?</AlertDialogTitle>
            <AlertDialogDescription>Previously synchronized classes will remain in your Google Calendar.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel disabled={Boolean(busy)}>Keep connected</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={Boolean(busy)} onClick={doDisconnect}>Disconnect</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

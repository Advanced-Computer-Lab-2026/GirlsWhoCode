import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { BarChart3, BookMarked, ChevronLeft, ChevronRight, History } from 'lucide-react';
import Panel from './Panel.jsx';
import TableWithoutCheckboxes from '../../components/advising/TableWithoutCheckboxes.jsx';
import { errorMessage, formatMinutes, mochiWorldApi } from '../../api/mochiWorld.js';
import MochiSkeleton from './MochiSkeleton.jsx';
import { useMochiResource } from './mochiData.js';

// The statistics and the first history page are kept between visits (and
// shared by the week and history pages), then revalidated quietly.
const loadJournal = () => Promise.all([mochiWorldApi.stats(), mochiWorldApi.history()]).then(([stats, history]) => ({ stats, history }));
const sessionKey = session => session.id ?? session._id ?? session.endedAt;
const sameFirstPage = (a, b) => Boolean(a && b) && a.sessions.length === b.sessions.length
    && a.sessions.every((session, i) => sessionKey(session) === sessionKey(b.sessions[i]));

const OUTCOME = { COMPLETED: 'Completed', ENDED_EARLY: 'Ended early', EXPIRED: 'Closed automatically' };
const dateTime = value => new Date(value).toLocaleString('en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' });
const HISTORY_PAGE = 8;
const HISTORY_COLUMNS = [
    { key: 'date', label: 'Date', render: s => dateTime(s.endedAt) },
    { key: 'course', label: 'Course', render: s => s.courseName ?? s.courseCode ?? 'General study' },
    { key: 'actual', label: 'Actual', render: s => formatMinutes(s.creditedFocusMinutes) },
    { key: 'planned', label: 'Planned', render: s => formatMinutes(s.plannedMinutes) },
    { key: 'status', label: 'Status', render: s => <span className="mochi-history-status" data-state={s.state}>{OUTCOME[s.state] ?? s.state}</span> },
];

function Stat({ label, value }) {
    return (
        <div className="mochi-stat">
            <span className="mochi-stat__value">{value}</span>
            <span className="mochi-stat__label">{label}</span>
        </div>
    );
}

// view="week": the weekly overview. view="history": every finished session.
export default function StatsPanel({ view = 'week' }) {
    const journal = useMochiResource('journal', loadJournal);
    const stats = journal.value?.stats ?? null;
    const firstPage = journal.value?.history ?? null;
    const [historyPage, setHistoryPage] = useState(0);
    // Older pages loaded while paging: { sessions, nextCursor }.
    const [older, setOlder] = useState(null);
    // A cursor whose page failed to load is not retried automatically.
    const [failedCursor, setFailedCursor] = useState(null);
    useEffect(() => { if (journal.error) toast.error(errorMessage(journal.error, 'Could not load your study statistics.')); }, [journal.error]);

    // When a refreshed first page differs (a session was recorded), start the
    // pager again from the newest sessions; an identical refresh keeps the place.
    const [shownFirstPage, setShownFirstPage] = useState(firstPage);
    if (shownFirstPage !== firstPage) {
        setShownFirstPage(firstPage);
        if (!sameFirstPage(shownFirstPage, firstPage)) { setHistoryPage(0); setOlder(null); setFailedCursor(null); }
    }
    const history = firstPage && {
        sessions: older ? [...firstPage.sessions, ...older.sessions] : firstPage.sessions,
        nextCursor: older ? older.nextCursor : firstPage.nextCursor,
    };

    // One pager over the whole history. Whenever the visible page is not full and
    // the server has more, the next cursor page is fetched, so pages always hold
    // consecutive records and every record stays reachable.
    const moreCursor = history?.nextCursor && history.nextCursor !== failedCursor ? history.nextCursor : null;
    const loadingMore = view === 'history' && Boolean(moreCursor)
        && (historyPage + 1) * HISTORY_PAGE > history.sessions.length;
    useEffect(() => {
        if (!loadingMore) return undefined;
        let live = true;
        mochiWorldApi.history(moreCursor).then(page => {
            if (live) setOlder(current => ({ sessions: [...(current?.sessions ?? []), ...page.sessions], nextCursor: page.nextCursor }));
        }, error => {
            if (!live) return;
            setFailedCursor(moreCursor);
            toast.error(errorMessage(error, 'Could not load older sessions.'));
        });
        return () => { live = false; };
    }, [loadingMore, moreCursor]);

    if (view === 'history') {
        if (!history) return <Panel className="mochi-keepsakes-sheet" title="Session history" icon={History}><MochiSkeleton variant="lines" label="Loading your session history" /></Panel>;
        const total = history.sessions.length;
        const start = historyPage * HISTORY_PAGE;
        const hasNext = start + HISTORY_PAGE < total || Boolean(moreCursor);
        return (
            <Panel className="mochi-keepsakes-sheet mochi-keepsakes-history" title="Session history" icon={History}
                subtitle="Finished focus sessions, newest first. Recorded time excludes pauses and breaks.">
                <TableWithoutCheckboxes className="mochi-history-table" columns={HISTORY_COLUMNS} rows={history.sessions.slice(start, start + HISTORY_PAGE)}
                    emptyMessage="No finished sessions yet. Completed and ended sessions appear here." scrollLabel="Session history table" />
                {total > 0 && <nav className="guc-advisor-pagination mochi-history-pager" aria-label="Session history pages">
                    <p className="guc-advisor-pagination-summary">Sessions <strong>{start + 1}–{Math.min(start + HISTORY_PAGE, total)}</strong>{history.nextCursor ? ' · older sessions load as you page' : <> of <strong>{total}</strong></>}</p>
                    <div className="guc-advisor-pagination-controls">
                        <button type="button" className="guc-advisor-pagination-button" aria-label="Previous page" disabled={historyPage === 0} onClick={() => setHistoryPage(p => p - 1)}><ChevronLeft size={18} /></button>
                        <span className="mochi-history-pager__page" aria-current="page">Page {historyPage + 1}</span>
                        <button type="button" className="guc-advisor-pagination-button" aria-label="Next page" aria-busy={loadingMore || undefined} disabled={!hasNext || loadingMore} onClick={() => setHistoryPage(p => p + 1)}><ChevronRight size={18} /></button>
                    </div>
                </nav>}
            </Panel>
        );
    }

    if (!stats) return <Panel className="mochi-keepsakes-sheet" title="Your study week" icon={BarChart3}><MochiSkeleton variant="stats" label="Loading your statistics" /></Panel>;
    const maxDay = Math.max(1, ...(stats.byDay ?? []).map(d => d.minutes));
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const studiedDays = stats.byDay.filter(day => day.minutes > 0).length;
    return (
        <Panel className="mochi-keepsakes-sheet mochi-keepsakes-stats" title="Your study week" icon={BarChart3} subtitle="Small steps, real progress.">
            <div className="mochi-keepsakes-metrics">
                <div className="mochi-keepsakes-hero">
                    <span className="mochi-keepsakes-hero__value">{formatMinutes(stats.weekMinutes)}</span>
                    <span className="mochi-keepsakes-hero__label">focused this week · {studiedDays} of 7 days</span>
                </div>
                <Stat label="Today" value={formatMinutes(stats.todayMinutes)} />
                <Stat label="Sessions completed" value={stats.weekCompletedSessions} />
                <Stat label="Goal time left" value={stats.goals?.length ? formatMinutes(stats.remainingTargetMinutes) : 'No goal yet'} />
            </div>
            <div className="mochi-keepsakes-chart" role="group" aria-label="Study time by day">
                {stats.byDay.map(day => (
                    <div key={day.date} className="mochi-keepsakes-chart__day" data-today={day.date === today} data-empty={day.minutes === 0}
                        aria-label={`${day.date}${day.date === today ? ', today' : ''}: ${day.minutes ? formatMinutes(day.minutes) : 'no focus time'}`}>
                        <span className="mochi-keepsakes-chart__value">{day.minutes ? formatMinutes(day.minutes) : '–'}</span>
                        <span className="mochi-keepsakes-chart__bar" aria-hidden="true">{day.minutes > 0 && <span style={{ height: `${Math.max(4, day.minutes / maxDay * 100)}%` }} />}</span>
                        <span className="mochi-keepsakes-chart__label">{new Date(`${day.date}T12:00:00Z`).toLocaleDateString('en', { weekday: 'short', timeZone: 'UTC' })}</span>
                    </div>
                ))}
            </div>
            <div className="mochi-keepsakes-courses">
                <p className="mochi-section__title"><BookMarked aria-hidden="true" />This week by course</p>
                {stats.byCourse.length === 0 ? <div className="mochi-empty">No focus time recorded this week. Start a focus session at the Study desk.</div> : (
                    <ul>
                        {stats.byCourse.map(c => {
                            const share = Math.round((c.minutes / Math.max(1, stats.weekMinutes)) * 100);
                            return (
                                <li key={c.courseOfferingId ?? 'general'}>
                                    <span className="mochi-keepsakes-courses__name">{c.courseName ?? c.courseCode ?? 'General study'}</span>
                                    <span className="mochi-keepsakes-courses__time">{formatMinutes(c.minutes)} <small>{share}%</small></span>
                                    <span className="mochi-progress" aria-hidden="true"><span style={{ width: `${share}%` }} /></span>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
            <details className="mochi-journal-lifetime"><summary>Lifetime totals and timing details</summary><p>Recorded: {formatMinutes(stats.lifetime.recordedMinutes)} · Eligible: {formatMinutes(stats.lifetime.eligibleMinutes)}</p><p className="mochi-muted">{stats.note ?? 'Recorded focus time excludes paused time and breaks.'}</p></details>
        </Panel>
    );
}

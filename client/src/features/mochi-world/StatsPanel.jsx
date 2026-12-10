import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button.jsx';
import { BarChart3, BookMarked, History } from 'lucide-react';
import Panel from './Panel.jsx';
import { errorMessage, formatMinutes, mochiWorldApi } from '../../api/mochiWorld.js';
import MochiSkeleton from './MochiSkeleton.jsx';

const OUTCOME = { COMPLETED: 'Completed', ENDED_EARLY: 'Ended early', EXPIRED: 'Closed automatically' };
const dateTime = value => new Date(value).toLocaleString('en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' });

function Stat({ label, value }) {
    return (
        <div className="mochi-stat">
            <span className="mochi-stat__label">{label}</span>
            <span className="mochi-stat__value">{value}</span>
        </div>
    );
}

export default function StatsPanel({ refreshKey }) {
    const [coursePage, setCoursePage] = useState(0);
    const [historyPage, setHistoryPage] = useState(0);
    const [stats, setStats] = useState(null);
    const [history, setHistory] = useState({ sessions: [], nextCursor: null });

    useEffect(() => {
        let live = true;
        Promise.all([mochiWorldApi.stats(), mochiWorldApi.history()]).then(([s, h]) => {
            if (!live) return;
            setStats(s);
            setCoursePage(0);
            setHistoryPage(0);
            setHistory(h);
        }, error => toast.error(errorMessage(error, 'Could not load your study statistics.')));
        return () => { live = false; };
    }, [refreshKey]);

    const more = async () => {
        try {
            const page = await mochiWorldApi.history(history.nextCursor);
            setHistory({ sessions: [...history.sessions, ...page.sessions], nextCursor: page.nextCursor });
        } catch (error) {
            toast.error(errorMessage(error));
        }
    };
    const maxDay = Math.max(1, ...(stats?.byDay ?? []).map(d => d.minutes));

    if (!stats) return <Panel title="This week" icon={BarChart3}><MochiSkeleton variant="stats" label="Loading your statistics" /></Panel>;
    return (
        <>
            <Panel className="mochi-journal-week" title="My study week" icon={BarChart3} subtitle="Small steps, real progress.">
                    <div className="mochi-journal-metrics">
                        <Stat label="Today" value={formatMinutes(stats.todayMinutes)} />
                        <Stat label="This week" value={formatMinutes(stats.weekMinutes)} />
                        <Stat label="Completed this week" value={stats.weekCompletedSessions} />
                        <Stat label="Goal time remaining" value={stats.goals?.length ? formatMinutes(stats.remainingTargetMinutes) : 'No goal yet'} />
                    </div>
                    <div className="mochi-journal-charts">
                        <div className="mochi-section">
                            <p className="mochi-section__title">By day</p>
                            <div className="mochi-week-chart" role="group" aria-label="Study time by day">
                                {stats.byDay.map(day => (
                                    <div key={day.date} className="mochi-week-chart__day" aria-label={`${day.date}: ${formatMinutes(day.minutes)}`}>
                                        <span className="mochi-week-chart__value">{formatMinutes(day.minutes)}</span>
                                        <div className="mochi-week-chart__track" aria-hidden="true">
                                            <span style={{ height: `${day.minutes / maxDay * 100}%` }} />
                                        </div>
                                        <span className="mochi-week-chart__label">{new Date(`${day.date}T12:00:00Z`).toLocaleDateString('en', { weekday: 'short', timeZone: 'UTC' })}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                        <div className="mochi-section">
                            <p className="mochi-section__title"><BookMarked aria-hidden="true" />This week by course</p>
                            {stats.byCourse.length === 0 ? <div className="mochi-empty">No focus time recorded this week. Start a focus session in the Study planner.</div>
                                : stats.byCourse.slice(coursePage * 3, coursePage * 3 + 3).map(c => (
                                    <div key={c.courseOfferingId ?? 'general'} className="grid gap-1 text-sm">
                                        <div className="flex justify-between"><span className="font-medium">{c.courseName ?? c.courseCode ?? 'General study'}</span>
                                            <span className="tabular-nums">{formatMinutes(c.minutes)}</span></div>
                                        <div className="mochi-progress" aria-hidden="true"><span style={{ width: `${(c.minutes / Math.max(1, stats.weekMinutes)) * 100}%` }} /></div>
                                    </div>
                                ))}
                            {stats.byCourse.length > 3 && <div className="mochi-journal-pagination"><button type="button" disabled={coursePage===0} onClick={()=>setCoursePage(v=>v-1)}>Previous</button><span>{coursePage+1} / {Math.ceil(stats.byCourse.length/3)}</span><button type="button" disabled={(coursePage+1)*3>=stats.byCourse.length} onClick={()=>setCoursePage(v=>v+1)}>Next</button></div>}
                        </div>
                    </div>
                    <details className="mochi-journal-lifetime"><summary>Lifetime totals and timing details</summary><p>Recorded: {formatMinutes(stats.lifetime.recordedMinutes)} · Eligible: {formatMinutes(stats.lifetime.eligibleMinutes)}</p><p className="mochi-muted">{stats.note ?? 'Recorded focus time excludes paused time and breaks.'}</p></details>
            </Panel>
            <Panel className="mochi-journal-history" title="Session history" icon={History}>
                        {history.sessions.length === 0 ? <div className="mochi-empty"><History aria-hidden="true" />No finished sessions yet. Completed and ended sessions appear here.</div> : (
                            <ul className="mochi-list">
                                {history.sessions.slice(historyPage*8,historyPage*8+8).map(s => (
                                    <li key={s.id} className="mochi-row flex-wrap justify-between text-sm">
                                        <span>{dateTime(s.endedAt)} · {s.courseCode ?? 'General study'}</span>
                                        <span className="mochi-muted">
                                            {OUTCOME[s.state]} · {formatMinutes(s.creditedFocusMinutes)} of {s.plannedMinutes}m
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {history.sessions.length>8 && <div className="mochi-journal-pagination"><button type="button" disabled={historyPage===0} onClick={()=>setHistoryPage(v=>v-1)}>Previous</button><span>{historyPage+1} / {Math.ceil(history.sessions.length/8)}</span><button type="button" disabled={(historyPage+1)*8>=history.sessions.length} onClick={()=>setHistoryPage(v=>v+1)}>Next</button></div>}
                        {history.nextCursor && <Button size="sm" variant="outline" className="justify-self-start" onClick={more}>Load more</Button>}
            </Panel>
        </>
    );
}

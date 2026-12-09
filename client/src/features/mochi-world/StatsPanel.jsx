import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card.jsx';
import { errorMessage, formatMinutes, mochiWorldApi } from '../../api/mochiWorld.js';

const OUTCOME = { COMPLETED: 'Completed', ENDED_EARLY: 'Ended early', EXPIRED: 'Closed automatically' };
const dateTime = value => new Date(value).toLocaleString('en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' });

function Stat({ label, value }) {
    return (
        <div className="rounded-lg border p-3">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="text-xl font-semibold tabular-nums">{value}</p>
        </div>
    );
}

export default function StatsPanel({ refreshKey }) {
    const [stats, setStats] = useState(null);
    const [history, setHistory] = useState({ sessions: [], nextCursor: null });

    useEffect(() => {
        let live = true;
        Promise.all([mochiWorldApi.stats(), mochiWorldApi.history()]).then(([s, h]) => {
            if (!live) return;
            setStats(s);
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

    return (
        <Card>
            <CardHeader>
                <CardTitle>Statistics and history</CardTitle>
                <CardDescription>{stats?.note ?? 'Recorded focus time excludes paused time and breaks.'}</CardDescription>
            </CardHeader>
            {stats && (
                <CardContent className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                        <Stat label="Today" value={formatMinutes(stats.todayMinutes)} />
                        <Stat label="This week" value={formatMinutes(stats.weekMinutes)} />
                        <Stat label="Completed this week" value={stats.weekCompletedSessions} />
                        <Stat label="Goal time remaining" value={formatMinutes(stats.remainingTargetMinutes)} />
                        <Stat label="Lifetime recorded" value={formatMinutes(stats.lifetime.recordedMinutes)} />
                        <Stat label="Lifetime eligible" value={formatMinutes(stats.lifetime.eligibleMinutes)} />
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                        <div className="space-y-2">
                            <p className="text-sm font-medium">This week by day</p>
                            {stats.byDay.map(day => (
                                <div key={day.date} className="flex items-center gap-2 text-sm">
                                    <span className="w-24 shrink-0 text-muted-foreground">{day.date}</span>
                                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                                        <div className="h-full bg-primary" style={{ width: `${(day.minutes / maxDay) * 100}%` }} />
                                    </div>
                                    <span className="w-14 text-right tabular-nums">{formatMinutes(day.minutes)}</span>
                                </div>
                            ))}
                        </div>
                        <div className="space-y-2">
                            <p className="text-sm font-medium">This week by course</p>
                            {stats.byCourse.length === 0 ? <p className="text-sm text-muted-foreground">No focus time recorded this week.</p>
                                : stats.byCourse.map(c => (
                                    <div key={c.courseOfferingId ?? 'general'} className="flex justify-between text-sm">
                                        <span>{c.courseCode ?? 'General study'}</span>
                                        <span className="tabular-nums">{formatMinutes(c.minutes)}</span>
                                    </div>
                                ))}
                        </div>
                    </div>
                    <div className="space-y-2">
                        <p className="text-sm font-medium">Session history</p>
                        {history.sessions.length === 0 ? <p className="text-sm text-muted-foreground">No finished sessions yet.</p> : (
                            <ul className="divide-y rounded-lg border">
                                {history.sessions.map(s => (
                                    <li key={s.id} className="flex flex-wrap justify-between gap-2 p-3 text-sm">
                                        <span>{dateTime(s.endedAt)} · {s.courseCode ?? 'General study'}</span>
                                        <span className="text-muted-foreground">
                                            {OUTCOME[s.state]} · {formatMinutes(s.creditedFocusMinutes)} of {s.plannedMinutes}m
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {history.nextCursor && <Button size="sm" variant="outline" onClick={more}>Load more</Button>}
                    </div>
                </CardContent>
            )}
        </Card>
    );
}

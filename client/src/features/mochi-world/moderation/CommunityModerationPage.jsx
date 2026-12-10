import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import AdvisorPageHeader from '../../../components/advising/AdvisorPageHeader.jsx';
import TableEmptyState from '../../../components/shared/TableEmptyState.jsx';
import { Badge } from '../../../components/ui/badge.jsx';
import { Button } from '../../../components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card.jsx';
import { Textarea } from '../../../components/ui/textarea.jsx';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../../components/ui/table.jsx';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
    AlertDialogHeader, AlertDialogTitle } from '../../../components/ui/alert-dialog.jsx';
import { communityModerationApi, errorMessage, MATERIAL_TYPE_LABELS, REPORT_REASON_LABELS, SEASON_LABELS } from '../../../api/mochiWorld.js';

const VIEWS = [['REPORTED', 'Reported'], ['HIDDEN', 'Hidden'], ['REMOVED', 'Removed']];
const ACTIONS = {
    HIDE: { label: 'Hide', title: 'Hide this resource?', description: 'Students can no longer see it. The contributor sees that it is hidden and your note. You can restore it later.' },
    RESTORE: { label: 'Restore', title: 'Restore this resource?', description: 'It becomes visible to students again.' },
    REMOVE: { label: 'Remove', destructive: true, title: 'Remove this resource permanently?', description: 'It is taken out of the community library for good, with all bookmarks, votes and study aids made from it. The contributor cannot share it again.' },
    DISMISS: { label: 'Dismiss reports', title: 'Dismiss the open reports?', description: 'The resource stays as it is and leaves the reported queue.' },
};
const STATUS_LABEL = { PUBLISHED: 'Visible', HIDDEN: 'Hidden', REMOVED: 'Removed' };
const formatDate = value => new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Cairo' });

// Coordinators review student reports about community library resources and
// can hide, restore or remove them. Reporters and contributors are not identified.
export default function CommunityModerationPage() {
    const [view, setView] = useState('REPORTED');
    const [rows, setRows] = useState({ items: [], loaded: false });
    const [selected, setSelected] = useState(null);
    const [pending, setPending] = useState(null);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [reload, setReload] = useState(0);

    useEffect(() => {
        let live = true;
        communityModerationApi.queue(view).then(items => { if (live) setRows({ items, loaded: true }); },
            error => { if (live) { setRows({ items: [], loaded: true }); toast.error(errorMessage(error, 'Could not load the moderation queue.')); } });
        return () => { live = false; };
    }, [view, reload]);

    const open = useCallback(async id => {
        try { setSelected(await communityModerationApi.resource(id)); } catch (error) { toast.error(errorMessage(error, 'Could not open that resource.')); }
    }, []);

    const act = async () => {
        setBusy(true);
        try {
            const updated = await communityModerationApi.act(selected.id, pending, note.trim());
            toast.success(pending === 'DISMISS' ? 'Reports dismissed.' : `Resource ${STATUS_LABEL[updated.status].toLowerCase()}.`);
            setSelected(updated);
            setPending(null);
            setNote('');
            setReload(k => k + 1);
        } catch (error) {
            toast.error(errorMessage(error, 'Could not apply that action.'));
        } finally {
            setBusy(false);
        }
    };

    const available = selected ? Object.keys(ACTIONS).filter(action => (
        action === 'RESTORE' ? selected.status === 'HIDDEN'
            : action === 'HIDE' ? selected.status === 'PUBLISHED'
                : action === 'DISMISS' ? selected.status !== 'REMOVED' && selected.openReports > 0
                    : selected.status !== 'REMOVED')) : [];

    return (
        <section className="space-y-6" aria-label="Community library moderation">
            <AdvisorPageHeader eyebrow="" title="Community Library Moderation"
                description="Review student reports about shared study resources in Mochi's World, and hide or remove resources that are inappropriate, misleading, copyrighted or confidential." />

            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Moderation queue">
                {VIEWS.map(([value, label]) => (
                    <Button key={value} size="sm" role="tab" aria-selected={view === value} variant={view === value ? 'default' : 'outline'}
                        onClick={() => { setView(value); setSelected(null); }}>{label}</Button>
                ))}
            </div>

            <Card>
                <CardContent className="pt-4">
                    {!rows.loaded ? <p className="text-sm text-muted-foreground">Loading…</p>
                        : rows.items.length === 0 ? (
                            <TableEmptyState showAction={false} title={view === 'REPORTED' ? 'No open reports' : `No ${view.toLowerCase()} resources`}
                                description={view === 'REPORTED' ? 'Resources that students report appear here.' : 'Nothing to show in this queue.'} />
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Resource</TableHead>
                                        <TableHead>Course</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead>Open reports</TableHead>
                                        <TableHead>Shared</TableHead>
                                        <TableHead><span className="sr-only">Actions</span></TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {rows.items.map(row => (
                                        <TableRow key={row.id} data-state={selected?.id === row.id ? 'selected' : undefined}>
                                            <TableCell className="font-medium">{row.title}</TableCell>
                                            <TableCell>{row.course.code}</TableCell>
                                            <TableCell><Badge variant={row.status === 'PUBLISHED' ? 'outline' : 'secondary'}>{STATUS_LABEL[row.status]}</Badge></TableCell>
                                            <TableCell>{row.openReports}</TableCell>
                                            <TableCell>{formatDate(row.publishedAt)}</TableCell>
                                            <TableCell className="text-right"><Button size="sm" variant="outline" onClick={() => open(row.id)}>Review</Button></TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                </CardContent>
            </Card>

            {selected && (
                <Card>
                    <CardHeader>
                        <div className="flex flex-wrap items-center gap-2">
                            <CardTitle>{selected.title}</CardTitle>
                            <Badge variant="outline">{STATUS_LABEL[selected.status]}</Badge>
                        </div>
                        <CardDescription>
                            {selected.course.code} · {selected.course.name} · {SEASON_LABELS[selected.season]} {selected.academicYear} · {MATERIAL_TYPE_LABELS[selected.materialType]}
                            {' · '}Contributor states: {selected.permissionBasis === 'OWN_WORK' ? 'own work' : 'shared with the author’s permission'}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {selected.description && <p className="text-sm">{selected.description}</p>}
                        {selected.moderation && (
                            <p className="text-sm text-muted-foreground">
                                Last action: {ACTIONS[selected.moderation.action].label} on {formatDate(selected.moderation.at)}{selected.moderation.note ? ` (“${selected.moderation.note}”)` : ''}
                            </p>
                        )}
                        <div className="space-y-2">
                            <p className="text-sm font-medium">Reports</p>
                            {selected.reports.length === 0 ? <p className="text-sm text-muted-foreground">No reports.</p> : (
                                <ul className="divide-y rounded-lg border text-sm">
                                    {selected.reports.map(report => (
                                        <li key={report.id} className="p-2">
                                            <span className="font-medium">{REPORT_REASON_LABELS[report.reason]}</span>
                                            <span className="text-muted-foreground"> · {formatDate(report.createdAt)} · {report.status === 'OPEN' ? 'Open' : 'Resolved'}</span>
                                            {report.note && <p className="text-muted-foreground">{report.note}</p>}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                        {selected.text !== null ? (
                            <details className="text-sm">
                                <summary className="cursor-pointer">Show the shared text</summary>
                                <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded-lg border p-2 font-sans">{selected.text}</pre>
                            </details>
                        ) : <p className="text-sm text-muted-foreground">The text is no longer available.</p>}
                        {available.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                                {available.map(action => (
                                    <Button key={action} size="sm" variant={ACTIONS[action].destructive ? 'destructive' : 'outline'}
                                        onClick={() => { setNote(''); setPending(action); }}>{ACTIONS[action].label}</Button>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

            <AlertDialog open={Boolean(pending)} onOpenChange={value => { if (!value && !busy) setPending(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{pending && ACTIONS[pending].title}</AlertDialogTitle>
                        <AlertDialogDescription>{pending && ACTIONS[pending].description}</AlertDialogDescription>
                    </AlertDialogHeader>
                    {(pending === 'HIDE' || pending === 'REMOVE') && (
                        <label className="grid gap-1 text-sm">
                            Note for the contributor (optional)
                            <Textarea rows={3} maxLength={500} value={note} onChange={e => setNote(e.target.value)} />
                        </label>
                    )}
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
                        <AlertDialogAction variant={pending && ACTIONS[pending].destructive ? 'destructive' : 'default'} disabled={busy} onClick={act}>
                            {pending && ACTIONS[pending].label}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </section>
    );
}

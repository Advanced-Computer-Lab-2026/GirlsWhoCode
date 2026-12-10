import ArchiveShelf from './ArchiveShelf.jsx';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Archive, Bookmark, BookmarkCheck, BookOpen, ChevronLeft, ChevronRight, Flag, Pencil, Search, Send, ThumbsUp, Undo2 } from 'lucide-react';
import { Button } from '../../../components/ui/button.jsx';
import Panel from '../Panel.jsx';
import { Input } from '../../../components/ui/input.jsx';
import { Textarea } from '../../../components/ui/textarea.jsx';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog.jsx';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
    AlertDialogHeader, AlertDialogTitle } from '../../../components/ui/alert-dialog.jsx';
import { academicYearOptions, errorMessage, MATERIAL_TYPE_LABELS, mochiWorldApi, REPORT_REASON_LABELS, SEASON_LABELS } from '../../../api/mochiWorld.js';
import CoursePicker from './CoursePicker.jsx';
import ArchiveReader from './ArchiveReader.jsx';
import ShareDialog from './ShareDialog.jsx';
import { generationFailure } from './useMaterial.js';
import MochiSkeleton from '../MochiSkeleton.jsx';

const selectClass = 'h-8 rounded-lg border bg-background px-2 text-sm';
const YEARS = academicYearOptions();
const NO_FILTERS = { courseId: '', q: '', materialType: '', academicYear: '', season: '', sort: 'helpful', page: 1 };
const STATUS_TEXT = { HIDDEN: 'Hidden by moderators', REMOVED: 'Removed by moderators' };
const clean = filters => Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== '' && v != null));

function ResourceList({ items, openId, onOpen, empty }) {
    if (items.length === 0) return <div className="mochi-empty"><Archive aria-hidden="true" />{empty}</div>;
    return (
        <ul className="mochi-list" aria-label="Shared resources">
            {items.map(item => (
                <li key={item.id} className="mochi-entry" data-state={openId === item.id ? 'inspected' : undefined}>
                    <span className="mochi-document-mark" aria-hidden="true"><BookOpen /></span>
                    <div className="mochi-entry__body">
                        <p className="mochi-entry__title">{item.title}</p>
                        {item.description && <p className="mochi-entry__text">{item.description}</p>}
                        <p className="mochi-row__meta">
                            <span className="mochi-chip" data-tone="pine">{item.course.code}</span>
                            <span className="mochi-chip">{SEASON_LABELS[item.season]} {item.academicYear}</span>
                            <span className="mochi-chip">{MATERIAL_TYPE_LABELS[item.materialType]}</span>
                            <span className="inline-flex items-center gap-1"><ThumbsUp className="size-3" aria-hidden="true" />{item.helpfulCount} found it helpful</span>
                            {item.bookmarked && <span className="inline-flex items-center gap-1"><BookmarkCheck className="size-3" aria-hidden="true" />Bookmarked</span>}
                            {item.status && STATUS_TEXT[item.status] && <span className="mochi-chip" data-tone="holly">{STATUS_TEXT[item.status]}</span>}
                        </p>
                    </div>
                    {item.status !== 'REMOVED' && (
                        <Button size="sm" variant={openId === item.id ? 'default' : 'outline'} onClick={() => onOpen(item.id)}>Open</Button>
                    )}
                </li>
            ))}
        </ul>
    );
}

export default function CommunityPanel({ onChanged }) {
    const [courses, setCourses] = useState([]);
    const [view, setView] = useState('browse');
    const [filters, setFilters] = useState(NO_FILTERS);
    const [advanced,setAdvanced] = useState(false);
    const [search, setSearch] = useState('');
    const [results, setResults] = useState({ items: [], total: 0, page: 1, pageSize: 20, loaded: false });
    const [list, setList] = useState({ items: [], loaded: false });
    const [resource, setResource] = useState(null);
    const [generating, setGenerating] = useState(null);
    const [failure, setFailure] = useState(null);
    const [reporting, setReporting] = useState(null);
    const [editing, setEditing] = useState(null);
    const [withdrawing, setWithdrawing] = useState(null);
    const [reload, setReload] = useState(0);
    const refresh = () => setReload(k => k + 1);

    useEffect(() => {
        mochiWorldApi.communityCourses().then(setCourses, error => toast.error(errorMessage(error, 'Could not load the course catalogue.')));
    }, []);

    useEffect(() => {
        let live = true;
        const load = view === 'browse' ? mochiWorldApi.community(clean(filters))
            : view === 'bookmarks' ? mochiWorldApi.communityBookmarks() : mochiWorldApi.communityMine();
        load.then(value => {
            if (!live) return;
            if (view === 'browse') setResults({ ...value, loaded: true }); else setList({ items: value, loaded: true });
        }, error => { if (live) toast.error(errorMessage(error, 'Could not load shared resources.')); });
        return () => { live = false; };
    }, [view, filters, reload]);

    const open = useCallback(async id => {
        setFailure(null);
        try { setResource(await mochiWorldApi.communityResource(id)); } catch (error) {
            toast.error(errorMessage(error, 'Could not open that resource.'));
            setResource(null);
            refresh();
        }
    }, []);
    const setFilter = patch => setFilters(f => ({ ...f, ...patch, page: patch.page ?? 1 }));
    const update = changed => { setResource(r => (r && r.id === changed.id ? { ...r, ...changed } : r)); refresh(); onChanged?.(); };

    const toggleHelpful = async () => {
        try { setResource(await mochiWorldApi.voteHelpful(resource.id, !resource.voted)); refresh(); } catch (error) { toast.error(errorMessage(error, 'Could not save your vote.')); }
    };
    const toggleBookmark = async () => {
        try {
            const { bookmarked } = await mochiWorldApi.setBookmark(resource.id, !resource.bookmarked);
            setResource(r => ({ ...r, bookmarked }));
            refresh();
        } catch (error) { toast.error(errorMessage(error, 'Could not update your bookmarks.')); }
    };
    const generate = async kind => {
        setGenerating(kind);
        setFailure(null);
        try { setResource(await mochiWorldApi.generateFromResource(resource.id, kind)); } catch (error) { setFailure(generationFailure(error, kind)); } finally { setGenerating(null); }
    };
    const withdraw = async () => {
        const target = withdrawing;
        setWithdrawing(null);
        try {
            await mochiWorldApi.withdrawContribution(target.id);
            toast.success('Resource withdrawn from the community library.');
            if (resource?.id === target.id) setResource(null);
            refresh();
            onChanged?.();
        } catch (error) { toast.error(errorMessage(error, 'Could not withdraw this resource.')); }
    };

    const pages = Math.max(1, Math.ceil(results.total / results.pageSize));
    // Other students' resources are always published; contributors also see moderation state.
    const live = Boolean(resource) && (!resource.mine || resource.status === 'PUBLISHED');
    const views = (
        <div className="mochi-segmented" role="tablist" aria-label="Community library views">
            {[['browse', 'Browse', Search], ['bookmarks', 'Bookmarks', Bookmark], ['mine', 'My contributions', Send]].map(([value, label, Icon]) => (
                <button key={value} type="button" role="tab" className="mochi-segment" aria-selected={view === value} onClick={() => setView(value)}>
                    <Icon aria-hidden="true" />{label}
                </button>
            ))}
        </div>
    );
    return (
        <div className="grid gap-4">
            <div className="mochi-reader-layout" data-reader-open={Boolean(resource)}>
                <Panel className="mochi-archive-browse" aria-hidden={Boolean(resource)} hidden={Boolean(resource)}>
                    {views}
                    {view === 'browse' && (
                        <>
                            <form className="mochi-filters" role="search" aria-label="Find shared resources"
                                onSubmit={event => { event.preventDefault(); setFilter({ q: search.trim() }); }}>
                                <div className="mochi-archive-course">
                                    <CoursePicker courses={courses} value={filters.courseId} onChange={courseId => setFilter({ courseId })}
                                        placeholder="All courses" ariaLabel="Course" />
                                </div>
                                <Input className="mochi-archive-search" type="search" maxLength={80} placeholder="Search titles" aria-label="Search titles" value={search}
                                    onChange={e => setSearch(e.target.value)} onBlur={() => setFilter({ q: search.trim() })}
                                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); setFilter({ q: search.trim() }); } }} />
                                <Button type="button" size="sm" variant="outline" aria-expanded={advanced} onClick={()=>setAdvanced(v=>!v)}>Filters{filters.materialType || filters.academicYear || filters.season || filters.sort!=='helpful' ? ' •' : ''}</Button>
                                <div className="mochi-archive-advanced" hidden={!advanced}>
                                <select className={selectClass} aria-label="Material type" value={filters.materialType} onChange={e => setFilter({ materialType: e.target.value })}>
                                    <option value="">All types</option>
                                    {Object.entries(MATERIAL_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                </select>
                                <select className={selectClass} aria-label="Academic year" value={filters.academicYear} onChange={e => setFilter({ academicYear: e.target.value })}>
                                    <option value="">All years</option>
                                    {YEARS.map(year => <option key={year} value={year}>{year}</option>)}
                                </select>
                                <select className={selectClass} aria-label="Term" value={filters.season} onChange={e => setFilter({ season: e.target.value })}>
                                    <option value="">All terms</option>
                                    {Object.entries(SEASON_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                </select>
                                <select className={selectClass} aria-label="Sort" value={filters.sort} onChange={e => setFilter({ sort: e.target.value })}>
                                    <option value="helpful">Most helpful</option>
                                    <option value="recent">Newest</option>
                                </select>
                            </div>
                            </form>
                            {!results.loaded ? <MochiSkeleton variant="list" label="Loading community resources" /> : (
                                <>
                                    <p className="mochi-muted" aria-live="polite">{results.total} resource{results.total === 1 ? '' : 's'}</p>
                                    <ArchiveShelf key={`${results.page}:${filters.courseId}:${filters.q}:${filters.materialType}:${filters.academicYear}:${filters.season}:${filters.sort}`} items={results.items} onOpen={open}><ResourceList items={results.items} openId={resource?.id} onOpen={open}
                                        empty="No shared resources match. Try another course or clear the filters." /></ArchiveShelf>
                                    {pages > 1 && (
                                        <nav className="flex items-center justify-between gap-2 text-sm" aria-label="Community result pages">
                                            <Button size="sm" variant="outline" disabled={results.page <= 1} onClick={() => setFilter({ page: results.page - 1 })}><ChevronLeft /> Previous</Button>
                                            <span>Results page {results.page} of {pages}</span>
                                            <Button size="sm" variant="outline" disabled={results.page >= pages} onClick={() => setFilter({ page: results.page + 1 })}>Next results <ChevronRight /></Button>
                                        </nav>
                                    )}
                                </>
                            )}
                        </>
                    )}
                    {view !== 'browse' && (!list.loaded ? <MochiSkeleton variant="list" label="Loading community resources" /> : (
                        <ResourceList items={list.items} openId={resource?.id} onOpen={open}
                            empty={view === 'bookmarks' ? 'No bookmarks yet. Bookmark resources you want to come back to.'
                                : 'You have not shared anything. Use Share next to one of your materials to contribute it.'} />
                    ))}
                </Panel>

                {resource ? (
                    <Panel className="mochi-reader" title={resource.title} icon={BookOpen} action={<Button size="sm" variant="outline" onClick={()=>setResource(null)}>Back to shelves</Button>}
                        subtitle={`${resource.course.code} · ${resource.course.name} · ${SEASON_LABELS[resource.season]} ${resource.academicYear} · ${MATERIAL_TYPE_LABELS[resource.materialType]}`}>
                        <div className="flex flex-wrap gap-1.5">
                            <span className="mochi-chip">Student contribution</span>
                            {resource.mine && <span className="mochi-chip" data-tone="pine">Shared by you</span>}
                            {resource.status === 'HIDDEN' && <span className="mochi-chip" data-tone="holly">Hidden by moderators</span>}
                        </div>
                        {resource.description && <p className="mochi-lede">{resource.description}</p>}
                        {resource.status === 'HIDDEN' && (
                            <p className="mochi-muted" role="status">
                                Other students cannot see this resource while moderators review it.{resource.moderationNote ? ` Note: ${resource.moderationNote}` : ''}
                            </p>
                        )}
                        <div className="flex flex-wrap gap-2">
                            {!resource.mine && (
                                <Button size="sm" variant={resource.voted ? 'default' : 'outline'} aria-pressed={resource.voted} onClick={toggleHelpful}>
                                    <ThumbsUp /> Helpful · {resource.helpfulCount}
                                </Button>
                            )}
                            {resource.mine && <span className="mochi-muted self-center">{resource.helpfulCount} found it helpful</span>}
                            <Button size="sm" variant="outline" aria-pressed={resource.bookmarked} onClick={toggleBookmark}>
                                {resource.bookmarked ? <><BookmarkCheck /> Bookmarked</> : <><Bookmark /> Bookmark</>}
                            </Button>
                            {!resource.mine && live && (
                                <Button size="sm" variant="ghost" onClick={() => setReporting({ id: resource.id, title: resource.title, reason: 'INAPPROPRIATE', note: '' })}>
                                    <Flag /> Report
                                </Button>
                            )}
                            {resource.mine && (
                                <>
                                    <Button size="sm" variant="outline" onClick={() => setEditing({ material: { id: resource.materialId, title: resource.title }, resource })}><Pencil /> Edit details</Button>
                                    <Button size="sm" variant="ghost" onClick={() => setWithdrawing(resource)}><Undo2 /> Withdraw</Button>
                                </>
                            )}
                        </div>
                        <ArchiveReader key={resource.id} material={resource} text={resource.text} allowAids={live} onGenerate={generate} generating={generating} failure={failure} sourceLabel="this shared resource" />
                    </Panel>
                ) : null}
            </div>

            <Dialog open={Boolean(reporting)} onOpenChange={value => { if (!value) setReporting(null); }}>
                <DialogContent>
                    <form className="space-y-4" onSubmit={async event => {
                        event.preventDefault();
                        try {
                            await mochiWorldApi.reportResource(reporting.id, { reason: reporting.reason, ...(reporting.note.trim() ? { note: reporting.note.trim() } : {}) });
                            toast.success('Thanks. Moderators will review this resource.');
                            setReporting(null);
                        } catch (error) { toast.error(errorMessage(error, 'Could not send the report.')); }
                    }}>
                        <DialogHeader>
                            <DialogTitle>Report {reporting?.title}</DialogTitle>
                            <DialogDescription>Coordinators review reports and can hide or remove resources. The contributor is not told who reported it.</DialogDescription>
                        </DialogHeader>
                        <label className="grid gap-1 text-sm">
                            Reason
                            <select className={selectClass} value={reporting?.reason ?? ''} onChange={e => setReporting({ ...reporting, reason: e.target.value })}>
                                {Object.entries(REPORT_REASON_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </label>
                        <label className="grid gap-1 text-sm">
                            Details (optional)
                            <Textarea rows={3} maxLength={500} value={reporting?.note ?? ''} onChange={e => setReporting({ ...reporting, note: e.target.value })} />
                        </label>
                        <DialogFooter>
                            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
                            <Button type="submit">Send report</Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {editing && <ShareDialog key={editing.resource.id} target={editing} courses={courses} onClose={() => setEditing(null)}
                onSaved={saved => { setEditing(null); update(saved); }} />}

            <AlertDialog open={Boolean(withdrawing)} onOpenChange={value => { if (!value) setWithdrawing(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Withdraw {withdrawing?.title}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Other students will no longer see it, and their bookmarks, helpful votes and study aids from it are removed. Your private copy in your materials stays.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction variant="destructive" onClick={withdraw}>Withdraw resource</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

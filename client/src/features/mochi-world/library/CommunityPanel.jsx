import LibraryScene from './LibraryScene.jsx';
import { volumeTransition } from './volumeTransition.js';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '../../../components/ui/dropdown-menu.jsx';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Archive, Bookmark, BookmarkCheck, BookOpen, ChevronRight, Flag, MoreHorizontal, Pencil, SlidersHorizontal, ThumbsUp, Undo2 } from 'lucide-react';
import { Button } from '../../../components/ui/button.jsx';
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
import { FilterChips, LibraryFrame, LibraryToolbar, Pager, ReaderIntro, ReaderShell, SearchField, ShelfNote, StatusRow, ViewToggle } from './LibraryChrome.jsx';
import { SHELF_SIZE } from './libraryUtils.js';
import { volumeTone } from './VolumeCover.jsx';

const selectClass = 'lib-select';
const YEARS = academicYearOptions();
const NO_FILTERS = { courseId: '', q: '', materialType: '', academicYear: '', season: '', sort: 'helpful', page: 1 };
const STATUS_TEXT = { HIDDEN: 'Hidden by moderators', REMOVED: 'Removed by moderators' };
const clean = filters => Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== '' && v != null));
const metaOf = item => [item.course.code, `${SEASON_LABELS[item.season]} ${item.academicYear}`, MATERIAL_TYPE_LABELS[item.materialType]].join(' · ');

function ResourceList({ items, onOpen, empty }) {
    if (items.length === 0) return <div className="lib-empty"><Archive aria-hidden="true" /><p>{empty}</p></div>;
    return (
        <ul className="lib-list" aria-label="Shared resources">
            {items.map(item => {
                const removed = item.status === 'REMOVED';
                return (
                    <li key={item.id} className="lib-row" data-tone={volumeTone(item.course.code)}>
                        <button type="button" className="lib-row__main" disabled={removed} onClick={() => onOpen(item.id)}>
                            <span className="lib-row__title">{item.title}</span>
                            {item.description && <span className="lib-row__desc">{item.description}</span>}
                            <span className="lib-row__meta">
                                {metaOf(item)}
                                <span className="lib-row__stat"><ThumbsUp aria-hidden="true" />{item.helpfulCount} helpful</span>
                                {item.bookmarked && <span className="lib-row__stat"><BookmarkCheck aria-hidden="true" />Bookmarked</span>}
                                {item.status && STATUS_TEXT[item.status] && <span className="lib-chip" data-tone="holly">{STATUS_TEXT[item.status]}</span>}
                            </span>
                        </button>
                        {!removed && <span className="lib-row__actions"><Button size="sm" variant="outline" onClick={() => onOpen(item.id)}>Open<ChevronRight /></Button></span>}
                    </li>
                );
            })}
        </ul>
    );
}

export default function CommunityPanel({ onChanged, initialView = 'browse', onSection }) {
    const [courses, setCourses] = useState([]);
    const [view, setView] = useState(initialView);
    const [display, setDisplay] = useState('shelf');
    const [filters, setFilters] = useState(NO_FILTERS);
    const [advanced, setAdvanced] = useState(false);
    const [search, setSearch] = useState('');
    const [shelf, setShelf] = useState(0);
    const [selectedId, setSelectedId] = useState(null);
    const [results, setResults] = useState({ items: [], total: 0, page: 1, pageSize: 20, loaded: false });
    const [list, setList] = useState({ items: [], loaded: false });
    const [resource, setResource] = useState(null);
    const [openingId, setOpeningId] = useState(null);
    const [generating, setGenerating] = useState(null);
    const [failure, setFailure] = useState(null);
    const [reporting, setReporting] = useState(null);
    const [editing, setEditing] = useState(null);
    const [withdrawing, setWithdrawing] = useState(null);
    const [reload, setReload] = useState(0);
    const refresh = () => setReload(k => k + 1);
    const [counts, setCounts] = useState(null);
    useEffect(() => {
        let live = true;
        Promise.all([mochiWorldApi.communityBookmarks(), mochiWorldApi.communityMine()])
            .then(([bookmarks, mine]) => { if (live) setCounts({ bookmarks: bookmarks.length, mine: mine.filter(item => item.status !== 'REMOVED').length }); }, () => {});
        return () => { live = false; };
    }, [reload]);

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
        try { const loaded = await mochiWorldApi.communityResource(id); volumeTransition(() => setResource(loaded)); } catch (error) {
            toast.error(errorMessage(error, 'Could not open that resource.'));
            setResource(null);
            refresh();
        }
    }, []);
    const setFilter = patch => { setShelf(0); setSelectedId(null); setFilters(f => ({ ...f, ...patch, page: patch.page ?? 1 })); };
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

    const dialogs = (
        <>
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
        </>
    );
    const pages = Math.max(1, Math.ceil(results.total / results.pageSize));
    // Other students' resources are always published; contributors also see moderation state.
    const live = Boolean(resource) && (!resource.mine || resource.status === 'PUBLISHED');

    // One pager over the whole catalogue. The server pages in blocks of
    // `pageSize`; the shelves show six at a time inside each block.
    const perPage = results.pageSize || 20;
    const shelvesPerPage = Math.ceil(perPage / SHELF_SIZE);
    const shelvesHere = Math.max(1, Math.ceil(results.items.length / SHELF_SIZE));
    const localShelf = Math.min(shelf, shelvesHere - 1);
    const totalShelves = Math.max(1, Math.floor(results.total / perPage) * shelvesPerPage + Math.ceil((results.total % perPage) / SHELF_SIZE));
    const shelfNumber = (results.page - 1) * shelvesPerPage + localShelf + 1;
    const books = results.items.slice(localShelf * SHELF_SIZE, (localShelf + 1) * SHELF_SIZE);
    const selected = books.find(item => item.id === selectedId) ?? books[0];
    const goShelf = next => { setShelf(next); setSelectedId(null); };
    const nextShelf = () => { if (localShelf < shelvesHere - 1) goShelf(localShelf + 1); else if (results.page < pages) { goShelf(0); setFilters(f => ({ ...f, page: f.page + 1 })); } };
    const prevShelf = () => { if (localShelf > 0) goShelf(localShelf - 1); else if (results.page > 1) { goShelf(shelvesPerPage - 1); setFilters(f => ({ ...f, page: f.page - 1 })); } };
    const pager = pages > 1 && <Pager name="Result pages" label={`Page ${results.page} of ${pages}`} canPrev={results.page > 1} canNext={results.page < pages}
        onPrev={() => setFilters(f => ({ ...f, page: f.page - 1 }))} onNext={() => setFilters(f => ({ ...f, page: f.page + 1 }))} />;
    const filterCount = [filters.courseId, filters.materialType, filters.academicYear, filters.season].filter(Boolean).length + (filters.sort !== 'helpful' ? 1 : 0);
    const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
    const openVolume = id => { setOpeningId(id); setSelectedId(id); open(id); };
    const closeVolume = () => volumeTransition(() => setResource(null));

    const toolbar = (
        <LibraryToolbar section="community" onSection={onSection}
            chips={<FilterChips label="Community views" chips={[
                { key: 'browse', label: 'Shared', count: results.loaded ? results.total : null, pressed: view === 'browse', onClick: () => setView('browse') },
                { key: 'bookmarks', label: 'Bookmarks', count: counts?.bookmarks, pressed: view === 'bookmarks', onClick: () => setView('bookmarks') },
                { key: 'mine', label: 'Mine', count: counts?.mine, pressed: view === 'mine', onClick: () => setView('mine') },
            ]} />}>
            <SearchField label="Search shared resources" placeholder="Search shared titles" value={search} onChange={setSearch}
                onSubmit={value => { if (view !== 'browse') setView('browse'); setFilter({ q: (value ?? search).trim() }); }} />
            <div className="lib-filters-anchor">
                <Button type="button" variant={advanced || filterCount ? 'secondary' : 'outline'} aria-expanded={advanced} aria-controls="lib-community-filters" onClick={() => setAdvanced(v => !v)}>
                    <SlidersHorizontal />Filters{filterCount > 0 && <span className="lib-count">{filterCount}</span>}
                </Button>
                {advanced && (
                    <div className="lib-filters" id="lib-community-filters" role="group" aria-label="Filter shared resources">
                        <div className="lib-filters__course">
                            <span>Course</span>
                            <CoursePicker courses={courses} value={filters.courseId} onChange={courseId => { if (view !== 'browse') setView('browse'); setFilter({ courseId }); }} placeholder="All courses" ariaLabel="Course" />
                        </div>
                        <label>Type<select className={selectClass} value={filters.materialType} onChange={e => setFilter({ materialType: e.target.value })}>
                            <option value="">All types</option>
                            {Object.entries(MATERIAL_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select></label>
                        <label>Year<select className={selectClass} value={filters.academicYear} onChange={e => setFilter({ academicYear: e.target.value })}>
                            <option value="">All years</option>
                            {YEARS.map(year => <option key={year} value={year}>{year}</option>)}
                        </select></label>
                        <label>Term<select className={selectClass} value={filters.season} onChange={e => setFilter({ season: e.target.value })}>
                            <option value="">All terms</option>
                            {Object.entries(SEASON_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select></label>
                        <label>Sort by<select className={selectClass} value={filters.sort} onChange={e => setFilter({ sort: e.target.value })}>
                            <option value="helpful">Most helpful</option>
                            <option value="recent">Newest</option>
                        </select></label>
                        <div className="lib-filters__end">
                            {filterCount > 0 && <Button type="button" size="sm" variant="ghost" onClick={() => setFilter({ courseId: '', materialType: '', academicYear: '', season: '', sort: 'helpful' })}>Clear filters</Button>}
                            <Button type="button" size="sm" onClick={() => setAdvanced(false)}>Done</Button>
                        </div>
                    </div>
                )}
            </div>
            <ViewToggle view={display} onChange={value => { setDisplay(value); goShelf(0); }} />
        </LibraryToolbar>
    );

    let body;
    if (resource) body = (
        <ReaderShell onBack={closeVolume} title={resource.title}
            chips={<>
                <span className="lib-chip" data-tone="pine">{resource.course.code}</span>
                <span className="lib-chip">{resource.mine ? 'Shared by you' : 'Student contribution'}</span>
                {resource.status === 'HIDDEN' && <span className="lib-chip" data-tone="holly">Hidden by moderators</span>}
            </>}
            menu={(resource.mine || live) && (
                <DropdownMenu>
                    <DropdownMenuTrigger render={<Button size="icon-sm" variant="ghost" aria-label={`More actions for ${resource.title}`} />}><MoreHorizontal /></DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="lib-menu">
                        {resource.mine ? <>
                            <DropdownMenuItem onClick={() => setEditing({ material: { id: resource.materialId, title: resource.title }, resource })}><Pencil />Edit details</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onClick={() => setWithdrawing(resource)}><Undo2 />Withdraw</DropdownMenuItem>
                        </> : <DropdownMenuItem onClick={() => setReporting({ id: resource.id, title: resource.title, reason: 'INAPPROPRIATE', note: '' })}><Flag />Report</DropdownMenuItem>}
                    </DropdownMenuContent>
                </DropdownMenu>
            )}>
            <ArchiveReader key={resource.id} material={resource} text={resource.text} allowAids={live} onGenerate={generate} generating={generating} failure={failure} sourceLabel="this shared resource"
                intro={<ReaderIntro meta={`${resource.course.name} · ${SEASON_LABELS[resource.season]} ${resource.academicYear} · ${MATERIAL_TYPE_LABELS[resource.materialType]}`}
                    description={resource.description} extra={<>
                        {resource.status === 'HIDDEN' && (
                            <p className="lib-notice" role="status">
                                Other students cannot see this resource while moderators review it.{resource.moderationNote ? ` Note: ${resource.moderationNote}` : ''}
                            </p>
                        )}
                        <div className="lib-page__social">
                            {resource.mine
                                ? <span className="lib-row__stat"><ThumbsUp aria-hidden="true" />{plural(resource.helpfulCount, 'student')} found it helpful</span>
                                : <Button size="sm" variant={resource.voted ? 'default' : 'outline'} aria-pressed={resource.voted} onClick={toggleHelpful}><ThumbsUp />Helpful · {resource.helpfulCount}</Button>}
                            <Button size="sm" variant={resource.bookmarked ? 'secondary' : 'outline'} aria-pressed={resource.bookmarked} onClick={toggleBookmark}>
                                {resource.bookmarked ? <><BookmarkCheck />Bookmarked</> : <><Bookmark />Bookmark</>}
                            </Button>
                        </div>
                    </>} />} />
        </ReaderShell>
    );
    else if (view === 'browse' && display === 'shelf') body = (
        <>
            {toolbar}
            <LibraryScene loading={!results.loaded} books={books} selected={selected} onSelect={setSelectedId} onOpen={openVolume} openingId={openingId}
                pager={{ canPrev: shelfNumber > 1, canNext: shelfNumber < totalShelves, onPrev: prevShelf, onNext: nextShelf }}
                shelfLabel={totalShelves > 1 ? `Shelf ${shelfNumber} of ${totalShelves}` : null}
                empty={<><strong>No shared resources match</strong><span>Try another course or clear the filters.</span></>}
                note={selected
                    ? <ShelfNote chip={selected.course.code} title={selected.title} meta={metaOf(selected).split(' · ').slice(1).join(' · ')}
                        details={<>
                            {selected.description && <p className="lib-note__desc">{selected.description}</p>}
                            <p className="lib-note__stat"><ThumbsUp aria-hidden="true" />{plural(selected.helpfulCount, 'student')} found it helpful{selected.bookmarked ? ' · Bookmarked' : ''}</p>
                        </>}
                        actions={<Button disabled={selected.status === 'REMOVED'} onClick={() => openVolume(selected.id)}><BookOpen />Open</Button>} />
                    : <div className="lib-note lib-note--empty">
                        <Button variant="outline" onClick={() => { setSearch(''); setFilters(NO_FILTERS); goShelf(0); }}>Clear filters</Button>
                    </div>} />
        </>
    );
    else {
        const browsing = view === 'browse';
        const ready = browsing ? results.loaded : list.loaded;
        body = (
            <>
                {toolbar}
                <section className="lib-pane" aria-label={browsing ? 'Shared resources' : view === 'bookmarks' ? 'Bookmarks' : 'My contributions'}>
                    {!ready ? <MochiSkeleton variant="list" label="Loading community resources" /> : browsing ? <>
                        <StatusRow pager={pager}>{plural(results.total, 'resource')}</StatusRow>
                        <ResourceList items={results.items} onOpen={openVolume} empty="No shared resources match. Try another course or clear the filters." />
                    </> : <>
                        <StatusRow>{list.items.length} {view === 'bookmarks' ? 'bookmarked' : 'shared'} resource{list.items.length === 1 ? '' : 's'}</StatusRow>
                        <ResourceList items={list.items} onOpen={openVolume}
                            empty={view === 'bookmarks' ? 'No bookmarks yet. Bookmark resources you want to come back to.'
                                : 'You have not shared anything. Use Share on one of your materials to contribute it.'} />
                    </>}
                </section>
            </>
        );
    }

    return (
        <>
            <LibraryFrame mode={resource ? 'reader' : view === 'browse' ? display : 'list'}>{body}</LibraryFrame>
            {dialogs}
        </>
    );
}

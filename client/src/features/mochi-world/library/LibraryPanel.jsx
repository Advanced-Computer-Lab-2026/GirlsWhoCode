import LibraryScene from './LibraryScene.jsx';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../../components/ui/button.jsx';
import { BookOpen, Check, Circle, FileText, MoreHorizontal, Pencil, Plus, Send, Trash2, Users } from 'lucide-react';
import { Input } from '../../../components/ui/input.jsx';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '../../../components/ui/dropdown-menu.jsx';
import { FilterChips, LibraryFrame, LibraryToolbar, ReaderShell, SearchField, ShelfNote, StatusRow, ViewToggle } from './LibraryChrome.jsx';
import { volumeTransition } from './volumeTransition.js';
import { courseOf, SHELF_SIZE } from './libraryUtils.js';
import { volumeTone } from './VolumeCover.jsx';
import './library.css';
import { Textarea } from '../../../components/ui/textarea.jsx';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog.jsx';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
    AlertDialogHeader, AlertDialogTitle } from '../../../components/ui/alert-dialog.jsx';
import { errorMessage, mochiWorldApi } from '../../../api/mochiWorld.js';
import CommunityPanel from './CommunityPanel.jsx';
import ArchiveReader from './ArchiveReader.jsx';
import ShareDialog from './ShareDialog.jsx';
import { useMaterialList, useOpenMaterial } from './useMaterial.js';
import MochiSkeleton from '../MochiSkeleton.jsx';

const selectClass = 'h-8 rounded-lg border bg-background px-2 text-sm';
const MIN_CHARS = 200;
const MAX_CHARS = 40_000;
const MAX_FILE_BYTES = 180 * 1024;
const EXTENSIONS = ['.txt', '.md', '.markdown'];
const EMPTY = { title: '', courseOfferingId: '', sourceType: 'PASTE', text: '', fileName: '', mimeType: '' };

function AddMaterialForm({ courses, onCreated }) {
    const [form, setForm] = useState(EMPTY);
    const [busy, setBusy] = useState(false);
    const [fileError, setFileError] = useState(null);

    const pickFile = async event => {
        const file = event.target.files?.[0];
        setFileError(null);
        if (!file) return;
        const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
        if (!EXTENSIONS.includes(ext)) { setFileError('Choose a .txt or .md file. For PDFs or slides, copy the text and paste it instead.'); return; }
        if (file.size > MAX_FILE_BYTES) { setFileError('That file is too large. Split it into smaller parts.'); return; }
        const text = await file.text();
        setForm(f => ({ ...f, text, fileName: file.name, mimeType: file.type, title: f.title || file.name.replace(/\.[^.]+$/, '').slice(0, 120) }));
    };

    const length = form.text.trim().length;
    const submit = async event => {
        event.preventDefault();
        setBusy(true);
        try {
            const created = await mochiWorldApi.createMaterial({
                title: form.title.trim(), courseOfferingId: form.courseOfferingId || null, sourceType: form.sourceType, text: form.text,
                ...(form.sourceType === 'FILE' ? { fileName: form.fileName, mimeType: form.mimeType } : {}),
            });
            toast.success('Study material saved.');
            setForm(EMPTY);
            onCreated(created);
        } catch (error) {
            toast.error(errorMessage(error, 'Could not save this material.'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <form className="space-y-3" onSubmit={submit}>
            <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-sm">
                    Title
                    <Input required maxLength={120} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
                </label>
                <label className="grid gap-1 text-sm">
                    Subject
                    <select className={selectClass} value={form.courseOfferingId} onChange={e => setForm({ ...form, courseOfferingId: e.target.value })}>
                        <option value="">General study</option>
                        {courses.map(c => <option key={c.courseOfferingId} value={c.courseOfferingId}>{c.code} · {c.name}</option>)}
                    </select>
                </label>
            </div>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="How to add material">
                {[['PASTE', 'Paste text'], ['FILE', 'Upload a file']].map(([value, text]) => (
                    <Button key={value} type="button" size="sm" role="radio" aria-checked={form.sourceType === value}
                        variant={form.sourceType === value ? 'default' : 'outline'}
                        onClick={() => { setFileError(null); setForm({ ...form, sourceType: value, text: '', fileName: '', mimeType: '' }); }}>{text}</Button>
                ))}
            </div>
            {form.sourceType === 'PASTE' ? (
                <label className="grid gap-1 text-sm">
                    Your notes
                    <Textarea rows={8} maxLength={MAX_CHARS} value={form.text} onChange={e => setForm({ ...form, text: e.target.value })} />
                </label>
            ) : (
                <label className="grid gap-1 text-sm">
                    Text file (.txt or .md)
                    <Input type="file" accept=".txt,.md,.markdown,text/plain,text/markdown" onChange={pickFile} />
                    {form.fileName && !fileError && <span className="text-muted-foreground">{form.fileName} · {length.toLocaleString()} characters</span>}
                    {fileError && <span className="text-destructive" role="alert">{fileError}</span>}
                </label>
            )}
            <p className="text-xs text-muted-foreground">
                {length.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters (at least {MIN_CHARS}). Only add material you are allowed to use.
                Study aids are generated from this text alone.
            </p>
            <Button type="submit" disabled={busy || length < MIN_CHARS || length > MAX_CHARS || !form.title.trim()}>
                {busy ? 'Saving…' : 'Save material'}
            </Button>
        </form>
    );
}

// The ⋯ menu for one of my materials: the less frequent actions, kept out of the way.
function MaterialMenu({ item, shared, onShare, onManage, onRename, onDelete }) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger render={<Button size="icon-sm" variant="ghost" aria-label={`More actions for ${item.title}`} />}>
                <MoreHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="lib-menu">
                {shared
                    ? <DropdownMenuItem onClick={onManage}><Users />Manage sharing</DropdownMenuItem>
                    : <DropdownMenuItem onClick={onShare}><Send />Share with classmates</DropdownMenuItem>}
                <DropdownMenuItem onClick={onRename}><Pencil />Rename</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={onDelete}><Trash2 />Delete</DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

const AIDS = [['SUMMARY', 'Summary'], ['FLASHCARDS', 'Flashcards'], ['QUESTIONS', 'Practice questions']];

// Which study aids a material already has (real flags from the library list).
function AidList({ item }) {
    return (
        <ul className="lib-aids" aria-label="Study aids">
            {AIDS.map(([key, label]) => {
                const ready = Boolean(item.generated?.[key]);
                return <li key={key} data-ready={ready}>{ready ? <Check aria-hidden="true" /> : <Circle aria-hidden="true" />}{label}<span className="sr-only">{ready ? ': ready' : ': not made yet'}</span></li>;
            })}
        </ul>
    );
}

export default function LibraryPanel({ courses }) {
    const [section, setSection] = useState('mine');
    const [refreshKey, setRefreshKey] = useState(0);
    const refresh = () => setRefreshKey(k => k + 1);
    const { items, loaded } = useMaterialList(refreshKey);
    const { material, setMaterial, open, generate, generating, failure } = useOpenMaterial(refresh, volumeTransition);
    const [renaming, setRenaming] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [adding, setAdding] = useState(false);
    const [view, setView] = useState('shelf');
    const [communityView, setCommunityView] = useState('browse');
    const [query, setQuery] = useState('');
    const [aid, setAid] = useState(null);
    const [shelf, setShelf] = useState(0);
    const [selectedId, setSelectedId] = useState(null);
    const [openingId, setOpeningId] = useState(null);
    // Community: which of my materials are shared, and the catalogue for the share dialog.
    const [sharedByMaterial, setSharedByMaterial] = useState(() => new Map());
    const [catalogue, setCatalogue] = useState(null);
    const [sharing, setSharing] = useState(null);
    useEffect(() => {
        let live = true;
        mochiWorldApi.communityMine().then(items => {
            if (live) setSharedByMaterial(new Map(items.filter(i => i.status !== 'REMOVED').map(i => [i.materialId, i])));
        }, () => {});
        return () => { live = false; };
    }, [refreshKey]);
    const startShare = async item => {
        try {
            const list = catalogue ?? await mochiWorldApi.communityCourses();
            setCatalogue(list);
            setSharing({ material: item });
        } catch (error) {
            toast.error(errorMessage(error, 'Could not load the course catalogue.'));
        }
    };

    const rename = async event => {
        event.preventDefault();
        try {
            const updated = await mochiWorldApi.renameMaterial(renaming.id, renaming.title.trim());
            if (material?.id === updated.id) setMaterial({ ...material, title: updated.title });
            setRenaming(null);
            refresh();
        } catch (error) {
            toast.error(errorMessage(error, 'Could not rename this material.'));
        }
    };
    const remove = async () => {
        const target = deleting;
        setDeleting(null);
        try {
            await mochiWorldApi.deleteMaterial(target.id);
            if (material?.id === target.id) setMaterial(null);
            toast.success('Material deleted.');
            refresh();
        } catch (error) {
            toast.error(errorMessage(error, 'Could not delete this material.'));
        }
    };

    const manageSharing = () => { setMaterial(null); setCommunityView('mine'); setSection('community'); };
    const changeSection = value => { setCommunityView('browse'); setSection(value); };
    if (section === 'community') return <div className="lib"><CommunityPanel onChanged={refresh} initialView={communityView} onSection={changeSection} /></div>;

    const openVolume = id => { setOpeningId(id); setSelectedId(id); open(id); };
    const closeVolume = () => volumeTransition(() => setMaterial(null));
    const menuFor = item => (
        <MaterialMenu item={item} shared={sharedByMaterial.has(item.id)} onShare={() => startShare(item)} onManage={manageSharing}
            onRename={() => setRenaming({ id: item.id, title: item.title })} onDelete={() => setDeleting(item)} />
    );
    const q = query.trim().toLowerCase();
    const matching = items.filter(item => `${item.title} ${courseOf(item)}`.toLowerCase().includes(q) && (!aid || item.generated?.[aid]));
    const shelves = Math.max(1, Math.ceil(matching.length / SHELF_SIZE));
    const current = Math.min(shelf, shelves - 1);
    const books = matching.slice(current * SHELF_SIZE, (current + 1) * SHELF_SIZE);
    const selected = books.find(item => item.id === selectedId) ?? books[0];
    const goShelf = next => { setShelf(next); setSelectedId(null); };
    const filtered = Boolean(q || aid);
    const clearFilters = () => { setQuery(''); setAid(null); goShelf(0); };
    const detailsOf = item => [`${item.source.charCount.toLocaleString()} characters`, sharedByMaterial.has(item.id) ? 'Shared with classmates' : 'Private'].join(' · ');
    const withAid = key => items.filter(item => item.generated?.[key]).length;
    const pickAid = key => { setAid(a => (a === key ? null : key)); goShelf(0); };

    const toolbar = (
        <LibraryToolbar section="mine" onSection={changeSection}
            chips={<FilterChips label="Show" chips={[
                { key: 'all', label: 'All notes', count: loaded ? items.length : null, pressed: !aid, onClick: () => { setAid(null); goShelf(0); } },
                { key: 'cards', label: 'Flashcards', count: loaded ? withAid('FLASHCARDS') : null, pressed: aid === 'FLASHCARDS', onClick: () => pickAid('FLASHCARDS') },
                { key: 'questions', label: 'Practice', count: loaded ? withAid('QUESTIONS') : null, pressed: aid === 'QUESTIONS', onClick: () => pickAid('QUESTIONS') },
            ]} />}>
            <SearchField label="Search your materials" placeholder="Search titles or courses" value={query} onChange={value => { setQuery(value); goShelf(0); }} />
            <ViewToggle view={view} onChange={setView} />
            <Button onClick={() => setAdding(true)}><Plus />Add material</Button>
        </LibraryToolbar>
    );

    let body;
    if (material) body = (
        <ReaderShell onBack={closeVolume} title={material.title}
            chips={<><span className="lib-chip" data-tone="pine">{material.courseCode ?? 'General study'}</span>
                <span className="lib-chip">{sharedByMaterial.has(material.id) ? 'Shared with classmates' : 'Private'}</span></>}
            menu={menuFor(material)}>
            <ArchiveReader key={material.id} material={material} text={material.sourceText} onGenerate={generate} generating={generating} failure={failure} />
        </ReaderShell>
    );
    else if (view === 'shelf') body = (
        <>
            {toolbar}
            <LibraryScene loading={!loaded} books={books} selected={selected} onSelect={setSelectedId} onOpen={openVolume} openingId={openingId}
                pager={{ canPrev: current > 0, canNext: current < shelves - 1, onPrev: () => goShelf(current - 1), onNext: () => goShelf(current + 1) }}
                shelfLabel={shelves > 1 ? `Shelf ${current + 1} of ${shelves}` : null}
                empty={items.length === 0
                    ? <><strong>Your shelves are empty</strong><span>Add your notes to make summaries, flashcards and practice questions.</span></>
                    : <><strong>No volumes match</strong><span>{q ? `Nothing matches “${query.trim()}”.` : 'No materials have this study aid yet.'}</span></>}
                note={selected
                    ? <ShelfNote chip={courseOf(selected)} title={selected.title} meta={detailsOf(selected)} details={<AidList item={selected} />}
                        actions={<><Button onClick={() => openVolume(selected.id)}><BookOpen />Open</Button>{menuFor(selected)}</>} />
                    : <div className="lib-note lib-note--empty">
                        {items.length === 0
                            ? <Button onClick={() => setAdding(true)}><Plus />Add your first notes</Button>
                            : <Button variant="outline" onClick={clearFilters}>Clear filters</Button>}
                    </div>} />
        </>
    );
    else body = (
        <>
            {toolbar}
            <section className="lib-pane" aria-label="My materials">
                {!loaded ? <MochiSkeleton variant="list" label="Loading your library" /> : <>
                    <StatusRow>{filtered ? `${matching.length} of ${items.length} materials` : `${items.length} material${items.length === 1 ? '' : 's'}`}</StatusRow>
                    {matching.length === 0 ? (
                        <div className="lib-empty">
                            <FileText aria-hidden="true" />
                            <strong>{items.length === 0 ? 'No materials yet' : 'Nothing matches'}</strong>
                            <p>{items.length === 0 ? 'Add your notes to turn them into summaries, flashcards and practice questions.' : 'Try a course code or another word from the title.'}</p>
                            {items.length === 0 ? <Button onClick={() => setAdding(true)}><Plus />Add material</Button> : <Button variant="outline" onClick={clearFilters}>Clear filters</Button>}
                        </div>
                    ) : (
                        <ul className="lib-list" aria-label="My materials">
                            {matching.map(item => (
                                <li key={item.id} className="lib-row" data-tone={volumeTone(courseOf(item))}>
                                    <button type="button" className="lib-row__main" onClick={() => openVolume(item.id)}>
                                        <span className="lib-row__title">{item.title}</span>
                                        <span className="lib-row__meta">{courseOf(item)} · {detailsOf(item)}</span>
                                    </button>
                                    <span className="lib-row__actions">{menuFor(item)}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </>}
            </section>
        </>
    );

    return (
        <div className="lib">
            <LibraryFrame mode={material ? 'reader' : view}>{body}</LibraryFrame>

            <Dialog open={adding} onOpenChange={setAdding}>
                <DialogContent className="sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Add material</DialogTitle>
                        <DialogDescription>Paste your notes or upload a text file. It stays private unless you share it.</DialogDescription>
                    </DialogHeader>
                    <AddMaterialForm courses={courses} onCreated={created => { setAdding(false); setMaterial(created); refresh(); }} />
                </DialogContent>
            </Dialog>

            {sharing && catalogue && (
                <ShareDialog target={sharing} courses={catalogue} onClose={() => setSharing(null)}
                    onSaved={() => { setSharing(null); refresh(); }} />
            )}

            <Dialog open={Boolean(renaming)} onOpenChange={value => { if (!value) setRenaming(null); }}>
                <DialogContent>
                    <form onSubmit={rename} className="space-y-4">
                        <DialogHeader><DialogTitle>Rename material</DialogTitle></DialogHeader>
                        <label className="grid gap-1 text-sm">
                            Title
                            <Input required maxLength={120} value={renaming?.title ?? ''} onChange={e => setRenaming({ ...renaming, title: e.target.value })} />
                        </label>
                        <DialogFooter>
                            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
                            <Button type="submit" disabled={!renaming?.title.trim()}>Save title</Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <AlertDialog open={Boolean(deleting)} onOpenChange={value => { if (!value) setDeleting(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete {deleting?.title}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This removes the material and everything generated from it. This cannot be undone.
                            {deleting && sharedByMaterial.has(deleting.id) ? ' It is also withdrawn from the community library.' : ''}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction variant="destructive" onClick={remove}>Delete material</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

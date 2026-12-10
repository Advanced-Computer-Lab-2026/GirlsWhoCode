import ArchiveShelf from './ArchiveShelf.jsx';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../../components/ui/button.jsx';
import { BookOpen, FileText, Library, Plus, Users } from 'lucide-react';
import Panel from '../Panel.jsx';
import { Input } from '../../../components/ui/input.jsx';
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

export default function LibraryPanel({ courses }) {
    const [section, setSection] = useState('mine');
    const [refreshKey, setRefreshKey] = useState(0);
    const refresh = () => setRefreshKey(k => k + 1);
    const { items, loaded } = useMaterialList(refreshKey);
    const { material, setMaterial, open, generate, generating, failure } = useOpenMaterial(refresh);
    const [renaming, setRenaming] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [adding, setAdding] = useState(false);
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

    const switcher = (
        <div className="mochi-segmented mochi-segmented--inline" role="tablist" aria-label="Learning library sections">
            {[['mine', 'My materials', FileText], ['community', 'Community library', Users]].map(([value, label, Icon]) => (
                <button key={value} type="button" role="tab" className="mochi-segment" aria-selected={section === value} onClick={() => setSection(value)}>
                    <Icon aria-hidden="true" />{label}
                </button>
            ))}
        </div>
    );
    const heading = (
        <div className="mochi-heading">
            <div>
                <h2 className="mochi-heading__title"><Library aria-hidden="true" />Learning library</h2>
                <p className="mochi-heading__text">{section === 'mine'
                    ? 'Your notes are private to you. Only the text you add is sent to the AI service to make study aids.'
                    : 'Shared study resources, organised by course. Not reviewed or approved by the university.'}</p>
            </div>
            {switcher}
        </div>
    );
    if (section === 'community') return <div className="mochi-library-workspace grid gap-3">{heading}<CommunityPanel onChanged={refresh} /></div>;

    return (
        <div className="mochi-library-workspace grid gap-3">
            {heading}
            <div className="mochi-reader-layout" data-reader-open={Boolean(material)}>
                <Panel className="mochi-archive-browse" hidden={Boolean(material)} aria-hidden={Boolean(material)}
                    action={<Button size="sm" onClick={() => setAdding(true)}><Plus /> Add material</Button>}>
                    {!loaded ? <MochiSkeleton variant="shelf" label="Loading your library" />
                        : items.length === 0 ? (
                            <ArchiveShelf items={[]} onOpen={open} empty="Add your first notes, or browse the Community library above."><div className="mochi-empty"><FileText aria-hidden="true" /><strong>No materials yet</strong>Add your notes to turn them into summaries, flashcards and practice questions.</div></ArchiveShelf>
                        ) : (
                            <ArchiveShelf items={items} onOpen={open}><ul className="mochi-list">
                                {items.map(item => (
                                    <li key={item.id} className="mochi-row flex-wrap" data-state={material?.id === item.id ? 'inspected' : undefined}>
                                        <span className="mochi-document-mark" aria-hidden="true"><FileText /></span>
                                        <span className="grid min-w-0 flex-1 gap-0.5">
                                            <span className="mochi-row__title"><span className="truncate">{item.title}</span></span>
                                            <span className="mochi-row__meta">
                                                <span>{item.courseCode ?? 'General study'}</span>
                                                <span>{item.source.charCount.toLocaleString()} characters</span>
                                                {sharedByMaterial.has(item.id) && <span className="mochi-chip" data-tone="pine">Shared</span>}
                                            </span>
                                        </span>
                                        <span className="flex flex-wrap gap-1">
                                            <Button size="sm" variant={material?.id === item.id ? 'default' : 'outline'} onClick={() => open(item.id)}>Open</Button>
                                            {sharedByMaterial.has(item.id)
                                                ? <Button size="sm" variant="ghost" onClick={() => setSection('community')}
                                                    title="Manage it under Community library, My contributions">Shared</Button>
                                                : <Button size="sm" variant="ghost" onClick={() => startShare(item)}>Share</Button>}
                                            <Button size="sm" variant="ghost" onClick={() => setRenaming({ id: item.id, title: item.title })}>Rename</Button>
                                            <Button size="sm" variant="ghost" onClick={() => setDeleting(item)}>Delete</Button>
                                        </span>
                                    </li>
                                ))}
                            </ul></ArchiveShelf>
                        )}
                </Panel>

                {material ? (
                    <Panel className="mochi-reader" title={material.title} icon={BookOpen} action={<Button size="sm" variant="outline" onClick={()=>setMaterial(null)}>Back to shelves</Button>} subtitle={material.courseCode ?? 'General study'}>
                        <div className="mochi-book-actions" role="group" aria-label="Manage this material">
                            {sharedByMaterial.has(material.id) ? <Button size="sm" variant="outline" onClick={()=>setSection('community')}>Manage sharing</Button> : <Button size="sm" variant="outline" onClick={()=>startShare(material)}>Share</Button>}
                            <Button size="sm" variant="outline" onClick={()=>setRenaming({id:material.id,title:material.title})}>Rename</Button>
                            <Button size="sm" variant="ghost" onClick={()=>setDeleting(material)}>Delete</Button>
                        </div>
                        <ArchiveReader key={material.id} material={material} text={material.sourceText} onGenerate={generate} generating={generating} failure={failure} />
                    </Panel>
                ) : null}
            </div>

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

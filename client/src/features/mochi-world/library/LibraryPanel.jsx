import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../../components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card.jsx';
import { Input } from '../../../components/ui/input.jsx';
import { Textarea } from '../../../components/ui/textarea.jsx';
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog.jsx';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
    AlertDialogHeader, AlertDialogTitle } from '../../../components/ui/alert-dialog.jsx';
import { errorMessage, mochiWorldApi } from '../../../api/mochiWorld.js';
import MaterialViewer from './MaterialViewer.jsx';
import { useMaterialList, useOpenMaterial } from './useMaterial.js';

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
    const [refreshKey, setRefreshKey] = useState(0);
    const refresh = () => setRefreshKey(k => k + 1);
    const { items, loaded } = useMaterialList(refreshKey);
    const { material, setMaterial, open, generate, generating } = useOpenMaterial(refresh);
    const [renaming, setRenaming] = useState(null);
    const [deleting, setDeleting] = useState(null);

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

    return (
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle>Learning library</CardTitle>
                    <CardDescription>
                        Save your own notes and turn them into summaries, flashcards and practice questions. Your materials are private to you,
                        and only the text you add is sent to the AI service.
                    </CardDescription>
                </CardHeader>
                <CardContent><AddMaterialForm courses={courses} onCreated={created => { setMaterial(created); refresh(); }} /></CardContent>
            </Card>

            <Card>
                <CardHeader><CardTitle>Your materials</CardTitle></CardHeader>
                <CardContent>
                    {!loaded ? <p className="text-sm text-muted-foreground">Loading…</p>
                        : items.length === 0 ? <p className="text-sm text-muted-foreground">No materials yet. Add your notes above to get started.</p>
                            : (
                                <ul className="divide-y rounded-lg border">
                                    {items.map(item => (
                                        <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 p-2 text-sm">
                                            <span>
                                                <span className="font-medium">{item.title}</span>
                                                <span className="text-muted-foreground"> · {item.courseCode ?? 'General study'} · {item.source.charCount.toLocaleString()} characters</span>
                                            </span>
                                            <span className="flex gap-1">
                                                <Button size="sm" variant={material?.id === item.id ? 'default' : 'outline'} onClick={() => open(item.id)}>Open</Button>
                                                <Button size="sm" variant="ghost" onClick={() => setRenaming({ id: item.id, title: item.title })}>Rename</Button>
                                                <Button size="sm" variant="ghost" onClick={() => setDeleting(item)}>Delete</Button>
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                </CardContent>
            </Card>

            {material && (
                <Card>
                    <CardHeader>
                        <CardTitle>{material.title}</CardTitle>
                        <CardDescription>{material.courseCode ?? 'General study'}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <MaterialViewer key={material.id} material={material} onGenerate={generate} generating={generating} />
                        <details className="text-sm">
                            <summary className="cursor-pointer">Show your original text</summary>
                            <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded-lg border p-2 font-sans">{material.sourceText}</pre>
                        </details>
                    </CardContent>
                </Card>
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
                        <AlertDialogDescription>This removes the material and everything generated from it. This cannot be undone.</AlertDialogDescription>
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

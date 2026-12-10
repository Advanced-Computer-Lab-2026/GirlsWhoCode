import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../../components/ui/button.jsx';
import { Input } from '../../../components/ui/input.jsx';
import { Textarea } from '../../../components/ui/textarea.jsx';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog.jsx';
import { academicYearOptions, errorMessage, MATERIAL_TYPE_LABELS, mochiWorldApi, SEASON_LABELS } from '../../../api/mochiWorld.js';
import CoursePicker from './CoursePicker.jsx';

const selectClass = 'h-8 rounded-lg border bg-background px-2 text-sm';
const YEARS = academicYearOptions();

function initial(target) {
    const r = target.resource;
    return {
        courseId: r?.course.id ?? '', title: r?.title ?? target.material.title, description: r?.description ?? '',
        materialType: r?.materialType ?? 'LECTURE_NOTES', academicYear: r?.academicYear ?? YEARS[0], season: r?.season ?? 'WINTER',
        permissionBasis: 'OWN_WORK', confirmRights: false, confirmNoRestricted: false,
    };
}

// Share one of your private materials with the community library, or edit the
// details of a resource you already shared. target = { material, resource? }.
export default function ShareDialog({ target, courses, onClose, onSaved }) {
    const [form, setForm] = useState(() => initial(target));
    const [busy, setBusy] = useState(false);
    const editing = Boolean(target.resource);
    const set = patch => setForm(f => ({ ...f, ...patch }));
    const ready = form.courseId && form.title.trim() && (editing || (form.confirmRights && form.confirmNoRestricted));

    const submit = async event => {
        event.preventDefault();
        setBusy(true);
        const details = { courseId: form.courseId, title: form.title.trim(), description: form.description.trim(),
            materialType: form.materialType, academicYear: form.academicYear, season: form.season };
        try {
            const saved = editing
                ? await mochiWorldApi.updateContribution(target.resource.id, details)
                : await mochiWorldApi.contribute({ ...details, materialId: target.material.id, permissionBasis: form.permissionBasis,
                    confirmRights: true, confirmNoRestricted: true });
            toast.success(editing ? 'Details updated.' : 'Shared with the community library.');
            onSaved(saved);
        } catch (error) {
            toast.error(errorMessage(error, editing ? 'Could not update the details.' : 'Could not share this material.'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
                <form onSubmit={submit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>{editing ? 'Edit shared resource' : 'Share with the community library'}</DialogTitle>
                        <DialogDescription>
                            {editing ? 'Only the details change; the shared text stays the same.'
                                : 'Other students will be able to read this text and generate their own study aids from it. Your name is not shown, and you can withdraw it at any time.'}
                        </DialogDescription>
                    </DialogHeader>
                    <label className="grid gap-1 text-sm">
                        Course
                        <CoursePicker courses={courses} value={form.courseId} onChange={courseId => set({ courseId })} required ariaLabel="Course" />
                    </label>
                    <label className="grid gap-1 text-sm">
                        Title
                        <Input required maxLength={120} value={form.title} onChange={e => set({ title: e.target.value })} />
                    </label>
                    <label className="grid gap-1 text-sm">
                        Description (optional)
                        <Textarea rows={3} maxLength={600} value={form.description} onChange={e => set({ description: e.target.value })} />
                    </label>
                    <div className="grid gap-3 sm:grid-cols-3">
                        <label className="grid gap-1 text-sm">
                            Type
                            <select className={selectClass} value={form.materialType} onChange={e => set({ materialType: e.target.value })}>
                                {Object.entries(MATERIAL_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </label>
                        <label className="grid gap-1 text-sm">
                            Academic year
                            <select className={selectClass} value={form.academicYear} onChange={e => set({ academicYear: e.target.value })}>
                                {YEARS.map(year => <option key={year} value={year}>{year}</option>)}
                            </select>
                        </label>
                        <label className="grid gap-1 text-sm">
                            Term
                            <select className={selectClass} value={form.season} onChange={e => set({ season: e.target.value })}>
                                {Object.entries(SEASON_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </label>
                    </div>
                    {!editing && (
                        <fieldset className="space-y-2 rounded-lg border p-3 text-sm">
                            <legend className="px-1 font-medium">Sharing permission</legend>
                            <div className="flex flex-wrap gap-4" role="radiogroup" aria-label="Who wrote this material">
                                {[['OWN_WORK', 'I wrote this myself'], ['PERMISSION', 'The author gave me permission']].map(([value, label]) => (
                                    <label key={value} className="flex items-center gap-2">
                                        <input type="radio" name="permissionBasis" value={value} checked={form.permissionBasis === value}
                                            onChange={() => set({ permissionBasis: value })} />
                                        {label}
                                    </label>
                                ))}
                            </div>
                            <label className="flex items-start gap-2">
                                <input type="checkbox" className="mt-1" checked={form.confirmRights} onChange={e => set({ confirmRights: e.target.checked })} />
                                <span>I have the right to share this material with GUC students.</span>
                            </label>
                            <label className="flex items-start gap-2">
                                <input type="checkbox" className="mt-1" checked={form.confirmNoRestricted} onChange={e => set({ confirmNoRestricted: e.target.checked })} />
                                <span>It is not an exam paper, instructor material or other confidential or copyrighted content shared without permission.</span>
                            </label>
                        </fieldset>
                    )}
                    <DialogFooter>
                        <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
                        <Button type="submit" disabled={busy || !ready}>{busy ? 'Saving…' : editing ? 'Save details' : 'Share resource'}</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button.jsx';
import { CircleCheck, Plus, Target } from 'lucide-react';
import Panel from './Panel.jsx';
import { Input } from '../../components/ui/input.jsx';
import { errorMessage, formatMinutes, mochiWorldApi } from '../../api/mochiWorld.js';

const EMPTY = { title: '', courseOfferingId: '', period: 'WEEKLY', targetMinutes: 120 };
const selectClass = 'h-8 rounded-lg border bg-background px-2';

function GoalForm({ initial, courses, submitLabel, onSubmit, onCancel }) {
    const [form, setForm] = useState(initial);
    const [busy, setBusy] = useState(false);
    const submit = async event => {
        event.preventDefault();
        setBusy(true);
        try {
            await onSubmit({ title: form.title.trim(), courseOfferingId: form.courseOfferingId || null,
                period: form.period, targetMinutes: Number(form.targetMinutes) });
        } catch (error) {
            toast.error(errorMessage(error));
        } finally {
            setBusy(false);
        }
    };
    return (
        <form className="grid gap-3" onSubmit={submit}>
            <label className="grid gap-1 text-sm">
                Goal
                <Input required maxLength={120} value={form.title} placeholder="e.g. Revise lecture notes"
                    onChange={e => setForm({ ...form, title: e.target.value })} />
            </label>
            <label className="grid gap-1 text-sm">
                Course
                <select className={selectClass} value={form.courseOfferingId}
                    onChange={e => setForm({ ...form, courseOfferingId: e.target.value })}>
                    <option value="">General</option>
                    {courses.map(c => <option key={c.courseOfferingId} value={c.courseOfferingId}>{c.code}</option>)}
                </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
                <label className="grid gap-1 text-sm">
                    Period
                    <select className={selectClass} value={form.period} onChange={e => setForm({ ...form, period: e.target.value })}>
                        <option value="DAILY">Daily</option>
                        <option value="WEEKLY">Weekly</option>
                    </select>
                </label>
                <label className="grid gap-1 text-sm">
                    Minutes
                    <Input type="number" required min={5} max={form.period === 'DAILY' ? 720 : 5040} value={form.targetMinutes}
                        onChange={e => setForm({ ...form, targetMinutes: e.target.value })} />
                </label>
            </div>
            <div className="flex gap-2">
                <Button type="submit" disabled={busy}>{submitLabel}</Button>
                {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>}
            </div>
        </form>
    );
}

const SLEEP_COATS = ['ginger', 'grey', 'black', 'white', 'calico', 'tabby'];
const GROUPS = [['DAILY', 'Today', 'Resets at midnight, Cairo time'], ['WEEKLY', 'This week', 'Resets on Monday']];

function GoalItem({ goal, manage, editing, courses, onEdit, onCancel, onSave, onDelete }) {
    const percent = Math.min(100, (goal.progressMinutes / goal.targetMinutes) * 100);
    if (editing) {
        return (
            <li className="mochi-plan-goal" data-editing="true">
                <GoalForm courses={courses} submitLabel="Save" onCancel={onCancel} onSubmit={onSave}
                    initial={{ title: goal.title, courseOfferingId: goal.courseOfferingId ?? '', period: goal.period, targetMinutes: goal.targetMinutes }} />
            </li>
        );
    }
    return (
        <li className="mochi-plan-goal" data-met={Boolean(goal.met)}>
            <div className="mochi-plan-goal__head">
                <p className="mochi-plan-goal__title">{goal.met && <CircleCheck aria-label="Goal achieved" />}<span>{goal.title}</span></p>
                <span className="mochi-plan-goal__amount">{formatMinutes(goal.progressMinutes)} / {formatMinutes(goal.targetMinutes)}</span>
            </div>
            <div className="mochi-progress" role="progressbar" aria-label={`${goal.title} progress`} aria-valuemin={0}
                aria-valuemax={goal.targetMinutes} aria-valuenow={Math.min(goal.progressMinutes, goal.targetMinutes)}>
                <span style={{ width: `${percent}%` }} />
            </div>
            <div className="mochi-plan-goal__meta">
                <span>{goal.courseCode ?? 'General'} · {goal.met ? 'Goal achieved' : `${formatMinutes(goal.remainingMinutes)} left`}</span>
                {manage && <span className="mochi-plan-goal__actions">
                    <Button size="sm" variant="outline" onClick={onEdit}>Edit</Button>
                    <Button size="sm" variant="ghost" className="mochi-plan-goal__delete" onClick={onDelete}>Delete</Button>
                </span>}
            </div>
        </li>
    );
}

export default function GoalsPanel({ goals, courses, companion = null, coursesNotice, onChanged }) {
    const [editing, setEditing] = useState(null);
    const [formKey, setFormKey] = useState(0);
    const [adding, setAdding] = useState(false);
    const [manage, setManage] = useState(false);

    const create = async goal => {
        await mochiWorldApi.createGoal(goal);
        setFormKey(k => k + 1);
        setAdding(false);
        toast.success('Study goal created.');
        onChanged();
    };
    const update = id => async goal => {
        await mochiWorldApi.updateGoal(id, goal);
        setEditing(null);
        toast.success('Study goal updated.');
        onChanged();
    };
    const remove = async goal => {
        if (!window.confirm(`Delete the goal "${goal.title}"? Your recorded focus time is kept.`)) return;
        try {
            await mochiWorldApi.deleteGoal(goal.id);
            toast.success('Study goal deleted.');
            onChanged();
        } catch (error) {
            toast.error(errorMessage(error));
        }
    };

    const achieved = goals.filter(goal => goal.met).length;
    const coat = SLEEP_COATS.includes(companion?.appearance?.coat) ? companion.appearance.coat : null;
    return (
        <Panel className="mochi-desk-goals" title="Study goals" icon={Target}
            action={<div className="flex gap-2"><Button size="sm" variant="outline" aria-expanded={manage} onClick={() => { setManage(v => !v); setEditing(null); }}> {manage ? 'Done' : 'Manage'}</Button>{!adding && <Button size="sm" variant="outline" onClick={() => setAdding(true)}><Plus /> New goal</Button>}</div>}>
                {achieved > 0 && <div className="mochi-plan-goals__cheer">
                    {coat && <img src={`/mochi-world/illustrated/cat-sleep-${coat}.png`} alt="" />}
                    <p><strong>{achieved} of {goals.length} {goals.length === 1 ? 'goal' : 'goals'} reached.</strong> <span>{companion?.name ?? 'Your companion'} is resting easy. Keep going at your own pace.</span></p>
                </div>}
                {coursesNotice && <p className="mochi-muted">Course goals are unavailable: {coursesNotice}</p>}
                {adding && <div className="mochi-plan-goals__new"><GoalForm key={formKey} initial={EMPTY} courses={courses} submitLabel="Add goal" onSubmit={create} onCancel={() => setAdding(false)} /></div>}
                {goals.length === 0 ? <p className="mochi-muted">No study goals yet. Add one to receive study suggestions.</p> : GROUPS.map(([period, title, note]) => {
                    const list = goals.filter(goal => goal.period === period);
                    if (!list.length) return null;
                    const done = list.filter(goal => goal.met).length;
                    return (
                        <section key={period} className="mochi-plan-goals__group" aria-label={`${title} goals`}>
                            <h3><span>{title}</span><small>{done} of {list.length} reached · {note}</small></h3>
                            <ul className="mochi-plan-goals__list">
                                {list.map(goal => (
                                    <GoalItem key={goal.id} goal={goal} manage={manage} editing={editing === goal.id} courses={courses}
                                        onEdit={() => setEditing(goal.id)} onCancel={() => setEditing(null)} onSave={update(goal.id)} onDelete={() => remove(goal)} />
                                ))}
                            </ul>
                        </section>
                    );
                })}
        </Panel>
    );
}

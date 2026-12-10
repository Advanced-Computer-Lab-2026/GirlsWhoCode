import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button.jsx';
import { Plus, Target } from 'lucide-react';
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

export default function GoalsPanel({ goals, courses, coursesNotice, onChanged }) {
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
    return (
        <Panel title="Study goals" icon={Target} subtitle="Daily goals reset at midnight, weekly goals on Monday (Cairo time)."
            action={<div className="flex gap-2"><Button size="sm" variant="outline" aria-expanded={manage} onClick={() => { setManage(v => !v); setEditing(null); }}> {manage ? 'Done' : 'Manage'}</Button>{!adding && <Button size="sm" variant="outline" onClick={() => setAdding(true)}><Plus /> New goal</Button>}</div>}>
                {achieved > 0 && <div className="mb-3 flex items-center gap-3 rounded-xl border bg-muted/30 p-3">
                    <img src="/mochi-world/illustrated/cat-sleep-ginger.png" alt="" className="h-14 w-20 shrink-0 object-contain" />
                    <div><p className="font-semibold">{achieved === 1 ? 'One goal achieved!' : `${achieved} goals achieved!`}</p><p className="mochi-muted">Your study time is adding up. Keep going at your own pace.</p></div>
                </div>}
                {coursesNotice && <p className="mochi-muted">Course goals are unavailable: {coursesNotice}</p>}
                {adding && <GoalForm key={formKey} initial={EMPTY} courses={courses} submitLabel="Add goal" onSubmit={create} onCancel={() => setAdding(false)} />}
                {goals.length === 0 ? <p className="mochi-muted">No study goals yet.</p> : (
                    <ul className="mochi-list">
                        {goals.map(goal => (
                            <li key={goal.id} className="grid gap-2 p-3 mochi-plan-goal" data-met={Boolean(goal.met)}>
                                {editing === goal.id ? (
                                    <GoalForm courses={courses} submitLabel="Save" onCancel={() => setEditing(null)} onSubmit={update(goal.id)}
                                        initial={{ title: goal.title, courseOfferingId: goal.courseOfferingId ?? '', period: goal.period, targetMinutes: goal.targetMinutes }} />
                                ) : (
                                    <>
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div>
                                                <p className="font-medium">{goal.met && <span aria-label="Goal achieved">✓ </span>}{goal.title}</p>
                                                <p className="mochi-muted">
                                                    {goal.courseCode ?? 'General'} · {goal.period === 'DAILY' ? 'Daily' : 'Weekly'} ·{' '}
                                                    {formatMinutes(goal.progressMinutes)} of {formatMinutes(goal.targetMinutes)}
                                                    {goal.met ? ' · Goal achieved' : ` · ${formatMinutes(goal.remainingMinutes)} left`}
                                                </p>
                                            </div>
                                            {manage && <div className="flex gap-2">
                                                <Button size="sm" variant="outline" onClick={() => setEditing(goal.id)}>Edit</Button>
                                                <Button size="sm" variant="destructive" onClick={() => remove(goal)}>Delete</Button>
                                            </div>}
                                        </div>
                                        <div className="mochi-progress" role="progressbar" aria-label={`${goal.title} progress`} aria-valuemin={0}
                                            aria-valuemax={goal.targetMinutes} aria-valuenow={Math.min(goal.progressMinutes, goal.targetMinutes)}>
                                            <span style={{ width: `${Math.min(100, (goal.progressMinutes / goal.targetMinutes) * 100)}%` }} />
                                        </div>
                                    </>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
        </Panel>
    );
}

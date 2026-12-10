import { useEffect, useId, useRef, useState } from 'react';
import { CalendarDays, CheckCircle2, ChevronDown, ChevronRight, Circle, Flag, ListTodo, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button.jsx';
import { Select, SelectContent, SelectItem, SelectTrigger } from '../../components/ui/select.jsx';
import { Input } from '../../components/ui/input.jsx';
import { ActionDialog } from '../../components/shared/ActionDialog.jsx';
import SearchableDropdown from '../../components/shared/SearchableDropdown.jsx';
import AdminDatePicker from '../../components/shared/AdminDatePicker.jsx';
import { State } from './shared.jsx';
import { errorMessage, formatDate, fromCairoInput, toCairoInput, teamUp, useTeamUp } from './resources.js';

const labels = { TODO: 'To do', IN_PROGRESS: 'In progress', DONE: 'Done' };

export function ProjectWork({ project, anchor }) {
    const formId = useId();
    const [refresh, setRefresh] = useState(0);
    const path = `/teams/${project.id}/work-items`;
    const result = useTeamUp(path, refresh);
    const roster = useTeamUp(project.isOwner ? `/teams/${project.id}/members` : null, refresh);
    const [collapsed, setCollapsed] = useState({});
    const pendingStatuses = useRef(new Set());
    const [statusBusy, setStatusBusy] = useState([]);
    const [statusOverrides, setStatusOverrides] = useState({ source: null, values: {} });
    const [mineOnly, setMineOnly] = useState(false);
    const [reassignTask, setReassignTask] = useState(null);
    const [kind, setKind] = useState(null);
    const [title, setTitle] = useState('');
    const [assignee, setAssignee] = useState('');
    const [milestone, setMilestone] = useState('');
    const [deadline, setDeadline] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const overrides = statusOverrides.source === result.data ? statusOverrides.values : {};
    const items = (result.data ?? []).map(item => Object.hasOwn(overrides, item.id) ? { ...item, status: overrides[item.id] } : item);
    const loaded = Boolean(result.data);
    useEffect(() => {
        if (!loaded || !['teamup-project-tasks', 'teamup-project-milestones'].includes(anchor)) return;
        const target = document.getElementById(anchor) ?? document.getElementById('teamup-project-tasks');
        target?.focus({ preventScroll: true });
        target?.scrollIntoView({ block: 'nearest' });
    }, [anchor, loaded]);
    const milestones = items.filter(item => item.kind === 'MILESTONE');
    const tasks = items.filter(item => item.kind === 'TASK');
    const today = toCairoInput(new Date()).slice(0, 10);
    function open(next, parent = '') {
        setKind(next); setTitle(''); setAssignee(''); setMilestone(parent); setDeadline(''); setError('');
    }
    async function submit(event) {
        event.preventDefault();
        if (busy || !title.trim() || !deadline || (kind === 'TASK' && !assignee)) return;
        setBusy(true); setError('');
        try {
            await teamUp(path, { method: 'post', data: { kind, title: title.trim(), deadline: fromCairoInput(`${deadline}T23:59`),
                assigneeMembershipId: kind === 'TASK' ? assignee : null, milestoneId: kind === 'TASK' && milestone ? milestone : null } });
            toast.success(kind === 'TASK' ? 'Task assigned.' : 'Milestone created.');
            setKind(null); setRefresh(value => value + 1);
        } catch (err) { setError(errorMessage(err)); }
        finally { setBusy(false); }
    }
    const visibleTasks = mineOnly ? tasks.filter(task => task.assignedToMe) : tasks;
    function progressLabel(group) {
        const done = group.filter(task => task.status === 'DONE').length;
        return `${done} of ${group.length} tasks complete${group.length ? ` · ${Math.round(done / group.length * 100)}%` : ''}`;
    }
    async function saveStatus(task, status) {
        if (!status || status === task.status || pendingStatuses.current.has(task.id) || busy) return;
        const source = result.data;
        function showStatus(value) {
            setStatusOverrides(previous => ({
                source,
                values: { ...(previous.source === source ? previous.values : {}), [task.id]: value },
            }));
        }
        pendingStatuses.current.add(task.id);
        setStatusBusy([...pendingStatuses.current]);
        showStatus(status);
        try {
            await teamUp(`${path}/${task.id}/status`, { method: 'patch', data: { status } });
        } catch (err) {
            showStatus(task.status);
            toast.error(errorMessage(err));
        } finally {
            pendingStatuses.current.delete(task.id);
            setStatusBusy([...pendingStatuses.current]);
        }
    }
    async function submitReassignment(event) {
        event.preventDefault();
        if (busy || !reassignTask || !assignee || pendingStatuses.current.size) return;
        setBusy(true); setError('');
        try {
            await teamUp(`${path}/${reassignTask.id}/assignee`, { method: 'patch', data: { assigneeMembershipId: assignee } });
            setReassignTask(null);
            setRefresh(value => value + 1);
            toast.success('Task reassigned.');
        } catch (err) { setError(errorMessage(err)); }
        finally { setBusy(false); }
    }
    function taskRows(group) {
        return <ul className="teamup-task-rows">{group.map(task => {
            const name = task.assigneeName || 'Unassigned';
            const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
            const assigneeLabel = name + (task.assignedToMe ? ' (you)' : '') + (!task.assigneeActive ? ' (former member)' : '');
            const canReassign = project.isOwner && !task.assigneeActive && task.status !== 'DONE';
            const AssigneeElement = canReassign ? 'button' : 'div';
            const Icon = task.status === 'DONE' ? CheckCircle2 : Circle;
            return <li className="teamup-task-row" key={task.id}>
                <Icon size={19} className="teamup-task-icon" data-status={task.status} aria-hidden="true" />
                <div className="teamup-task-title"><strong>{task.title}</strong><span><CalendarDays size={14} aria-hidden="true" />{formatDate(task.deadline)}</span></div>
                {(project.isOwner || task.assignedToMe) ? <Select value={task.status} onValueChange={value => saveStatus(task, value)} disabled={statusBusy.includes(task.id) || busy}>
                    <SelectTrigger size="sm" className="teamup-task-status" data-status={task.status} aria-label={`Status for ${task.title}`}>{labels[task.status]}</SelectTrigger>
                    <SelectContent align="end" alignItemWithTrigger={false}>{Object.entries(labels).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
                </Select> : <span className="teamup-task-status" data-status={task.status}>{labels[task.status]}</span>}
                <AssigneeElement className="teamup-task-assignee" title={canReassign ? 'Reassign task' : assigneeLabel}
                    aria-label={canReassign ? `Reassign ${task.title}, currently ${assigneeLabel}` : assigneeLabel}
                    {...(canReassign ? { type: 'button', disabled: busy || statusBusy.length > 0 || !roster.data?.length,
                        onClick: () => { setReassignTask(task); setAssignee(''); setError(''); } } : {})}>
                    <span className="teamup-task-avatar" aria-hidden="true">{initials}</span>
                    <span className="teamup-task-assignee-name">{assigneeLabel}</span>
                    {canReassign && <ChevronDown size={14} aria-hidden="true" />}
                </AssigneeElement>
            </li>;
        })}</ul>;
    }
    function workGroup(item, group, allGroup, anchorId) {
        const key = item?.id ?? 'standalone';
        const expanded = !collapsed[key];
        const Icon = item ? Flag : ListTodo;
        return <section className="teamup-task-group" key={key} id={anchorId} tabIndex={anchorId ? -1 : undefined}>
            <button type="button" className="teamup-task-group-heading" aria-expanded={expanded}
                onClick={() => setCollapsed(previous => ({ ...previous, [key]: expanded }))}>
                {expanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                <Icon size={20} className="teamup-task-group-icon" aria-hidden="true" />
                <span className="teamup-task-group-title"><strong>{item?.title ?? 'Standalone tasks'}</strong>
                    <small>{item ? `Due ${formatDate(item.deadline)} · ` : ''}{allGroup.length} {allGroup.length === 1 ? 'task' : 'tasks'}{mineOnly ? ` · ${group.length} yours` : ''}</small></span>
                <span className="teamup-task-group-progress"><small>{progressLabel(allGroup)}</small>
                    {!!allGroup.length && <progress className="teamup-work-progress" aria-label={`Completion of ${item?.title ?? 'standalone tasks'}`} value={allGroup.filter(task => task.status === 'DONE').length} max={allGroup.length} />}</span>
            </button>
            {expanded && <div>
                {group.length ? taskRows(group) : <p className="teamup-task-empty">No tasks assigned to this milestone yet.</p>}
                {project.isOwner && <button type="button" className="teamup-task-add" disabled={!roster.data?.length || busy || statusBusy.length > 0} onClick={() => open('TASK', item?.id ?? '')}><Plus size={16} /> Add task</button>}
            </div>}
        </section>;
    }
    return <section>
        <div className="teamup-section-head"><div><span className="village-eyebrow">The Advent Planner</span><h3>Tasks &amp; milestones</h3></div>{project.isOwner && <div className="teamup-actions">
            <Button variant="outline" disabled={!result.data || statusBusy.length > 0} onClick={() => open('MILESTONE')}>Create milestone</Button>
            <Button disabled={!result.data || !roster.data?.length || statusBusy.length > 0} onClick={() => open('TASK')}>Create task</Button>
        </div>}</div>
        {project.isOwner && roster.error && <State result={roster} retry={() => setRefresh(value => value + 1)} label="Loading team members" skeleton="members" />}
        {!result.data ? <State result={result} retry={() => setRefresh(value => value + 1)} label="Loading tasks and milestones" skeleton="work" /> : <div className="teamup-task-work">
            <div className="teamup-task-overall">
                <div className="teamup-section-head"><strong>Project progress</strong><strong>{tasks.length ? Math.round(tasks.filter(task => task.status === 'DONE').length / tasks.length * 100) : 0}% complete</strong></div>
                {!!tasks.length && <progress className="teamup-work-progress" aria-label="Task completion" value={tasks.filter(task => task.status === 'DONE').length} max={tasks.length} />}
                <p>{tasks.filter(task => task.status === 'DONE').length} of {tasks.length} tasks complete · {tasks.filter(task => task.assignedToMe && task.status !== 'DONE').length} assigned to you remaining</p>
            </div>
            <div className="teamup-task-toolbar" id="teamup-project-tasks" tabIndex={-1}>
                <div className="teamup-task-filter" role="group" aria-label="Filter tasks">
                    <Button size="sm" variant={mineOnly ? 'ghost' : 'outline'} aria-pressed={!mineOnly} onClick={() => setMineOnly(false)}>All tasks</Button>
                    <Button size="sm" variant={mineOnly ? 'outline' : 'ghost'} aria-pressed={mineOnly} onClick={() => setMineOnly(true)}>My tasks</Button>
                </div><span>Deadlines in Cairo time</span>
            </div>
            {!items.length && <p>No tasks or milestones yet.</p>}
            {mineOnly && !visibleTasks.length && <p>No tasks assigned to you.</p>}
            {milestones.filter(item => !mineOnly || visibleTasks.some(task => task.milestoneId === item.id)).map((item, index) =>
                workGroup(item, visibleTasks.filter(task => task.milestoneId === item.id), tasks.filter(task => task.milestoneId === item.id), index === 0 ? 'teamup-project-milestones' : undefined))}
            {visibleTasks.some(task => !task.milestoneId) && workGroup(null, visibleTasks.filter(task => !task.milestoneId), tasks.filter(task => !task.milestoneId))}
        </div>}
        {reassignTask && <ActionDialog open className="teamup-work-dialog" busy={busy}
            onClose={() => !busy && setReassignTask(null)} icon={ListTodo}
            title="Reassign task" description="Choose an accepted team member to continue this unfinished task."
            footer={<><Button variant="outline" className="action-dialog-cancel" disabled={busy} onClick={() => setReassignTask(null)}>Cancel</Button>
                <Button type="submit" form={formId} className="action-dialog-submit" disabled={busy || !assignee || statusBusy.length > 0}>{busy ? 'Saving…' : 'Reassign task'}</Button></>}>
            <form id={formId} onSubmit={submitReassignment} className="grid gap-3">
                <div className="action-dialog-context"><h3>{reassignTask.title}</h3><p>Previous assignee: {reassignTask.assigneeName} (former member)</p></div>
                <div className="action-dialog-field"><label htmlFor={`${formId}-assignee`}>New assignee</label><SearchableDropdown inlineMenu id={`${formId}-assignee`} value={assignee} onChange={setAssignee} disabled={busy} allowEmpty={false} placeholder="Select a team member" options={(roster.data ?? []).map(member => ({ value: member.id, label: `${member.name} · ${member.roleTitle}` }))} /></div>
                {error && <p className="action-dialog-field-error" role="alert">{error}</p>}
            </form>
        </ActionDialog>}
        {kind && <ActionDialog open className="teamup-work-dialog" busy={busy} onClose={() => !busy && setKind(null)} icon={ListTodo}
            title={kind === 'TASK' ? 'Create task' : 'Create milestone'} description="Plan work within your project team."
            footer={<><Button type="button" variant="outline" className="action-dialog-cancel" disabled={busy} onClick={() => setKind(null)}>Cancel</Button>
                <Button type="submit" form={formId} className="action-dialog-submit" disabled={busy || !title.trim() || !deadline || (kind === 'TASK' && !assignee)}>{busy ? 'Saving…' : kind === 'TASK' ? 'Assign task' : 'Create milestone'}</Button></>}>
            <form id={formId} onSubmit={submit} className="grid gap-3">
                <div className="action-dialog-context"><h3>{project.title}</h3><p>{kind === 'TASK' ? 'Assign work to an accepted team member.' : 'Define a shared team goal.'}</p></div>
                <div className="action-dialog-field"><label htmlFor={`${formId}-title`}>Title</label><Input id={`${formId}-title`} value={title} maxLength={120} required disabled={busy} onChange={event => setTitle(event.target.value)} /></div>
                {kind === 'TASK' && <>
                    <div className="action-dialog-field"><label htmlFor={`${formId}-assignee`}>Assignee</label><SearchableDropdown inlineMenu id={`${formId}-assignee`} value={assignee} onChange={setAssignee} disabled={busy} allowEmpty={false} placeholder="Select a team member" options={(roster.data ?? []).map(member => ({ value: member.id, label: `${member.name} · ${member.roleTitle}` }))} /></div>
                    <div className="action-dialog-field"><label htmlFor={`${formId}-milestone`}>Milestone (optional)</label><SearchableDropdown inlineMenu id={`${formId}-milestone`} value={milestone} onChange={setMilestone} disabled={busy} placeholder="No milestone" options={milestones.map(item => ({ value: item.id, label: item.title }))} /></div>
                </>}
                <div className="action-dialog-field"><label htmlFor={`${formId}-deadline`}>Deadline</label><AdminDatePicker id={`${formId}-deadline`} value={deadline} min={today} required disabled={busy} onChange={event => setDeadline(event.target.value)} /><span className="action-dialog-helper">Due at 23:59 Cairo time.</span></div>
                {error && <p className="action-dialog-field-error" role="alert">{error}</p>}
            </form>
        </ActionDialog>}
    </section>;
}

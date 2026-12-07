import { useId, useState } from 'react';
import { ListTodo } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button.jsx';
import { Input } from '../../components/ui/input.jsx';
import { ActionDialog } from '../../components/shared/ActionDialog.jsx';
import SearchableDropdown from '../../components/shared/SearchableDropdown.jsx';
import AdminDatePicker from '../../components/shared/AdminDatePicker.jsx';
import { State } from './shared.jsx';
import { errorMessage, formatDate, fromCairoInput, toCairoInput, teamUp, useTeamUp } from './resources.js';

const labels = { TODO: 'To do', IN_PROGRESS: 'In progress', DONE: 'Done' };

export function ProjectWork({ project }) {
    const formId = useId();
    const [refresh, setRefresh] = useState(0);
    const path = `/teams/${project.id}/work-items`;
    const result = useTeamUp(path, refresh);
    const roster = useTeamUp(project.isOwner ? `/teams/${project.id}/members` : null, refresh);
    const [editing, setEditing] = useState(null);
    const [nextStatus, setNextStatus] = useState('');
    const [mineOnly, setMineOnly] = useState(false);
    const [kind, setKind] = useState(null);
    const [title, setTitle] = useState('');
    const [assignee, setAssignee] = useState('');
    const [milestone, setMilestone] = useState('');
    const [deadline, setDeadline] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const items = result.data ?? [];
    const milestones = items.filter(item => item.kind === 'MILESTONE');
    const tasks = items.filter(item => item.kind === 'TASK');
    const today = toCairoInput(new Date()).slice(0, 10);
    function open(next) {
        setKind(next); setTitle(''); setAssignee(''); setMilestone(''); setDeadline(''); setError('');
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
    function openStatus(task) {
        setEditing(task); setNextStatus(task.status); setError('');
    }
    async function saveStatus() {
        if (!editing || busy || nextStatus === editing.status) return;
        setBusy(true); setError('');
        try {
            await teamUp(`${path}/${editing.id}/status`, { method: 'patch', data: { status: nextStatus } });
            toast.success('Task status updated.');
            setEditing(null); setRefresh(value => value + 1);
        } catch (err) { setError(errorMessage(err)); }
        finally { setBusy(false); }
    }
    function taskTable(group) {
        if (!group.length) return null;
        return <div className="teamup-work-table"><table>
            <thead><tr><th>Task</th><th>Assignee</th><th>Deadline (Cairo)</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>{group.map(task => <tr key={task.id}>
                <td><strong>{task.title}</strong></td><td>{task.assigneeName}{task.assignedToMe ? ' (you)' : ''}{!task.assigneeActive ? ' (former member)' : ''}</td>
                <td>{formatDate(task.deadline)}</td><td><span className="teamup-status" data-status={task.status === 'DONE' ? 'CONFIRMED' : task.status}>{labels[task.status]}</span></td>
                <td>{(project.isOwner || task.assignedToMe) && <Button size="sm" variant="outline" onClick={() => openStatus(task)}>Update status</Button>}</td>
            </tr>)}</tbody>
        </table></div>;
    }
    return <section>
        <div className="teamup-section-head"><h3>Tasks &amp; milestones</h3>{project.isOwner && <div className="teamup-actions">
            <Button variant="outline" disabled={!result.data} onClick={() => open('MILESTONE')}>Create milestone</Button>
            <Button disabled={!result.data || !roster.data?.length} onClick={() => open('TASK')}>Create task</Button>
        </div>}</div>
        {project.isOwner && roster.error && <State result={roster} retry={() => setRefresh(value => value + 1)} label="Loading team members" />}
        {!result.data ? <State result={result} retry={() => setRefresh(value => value + 1)} label="Loading tasks and milestones" /> : <div className="teamup-role-list">
            <div className="teamup-section-head"><p>{progressLabel(tasks)} · {tasks.filter(task => task.assignedToMe && task.status !== 'DONE').length} assigned to you remaining</p>
                <Button variant="outline" aria-pressed={mineOnly} onClick={() => setMineOnly(value => !value)}>{mineOnly ? 'Show all tasks' : 'My tasks only'}</Button></div>
            {!!tasks.length && <progress className="teamup-work-progress" aria-label="Task completion" value={tasks.filter(task => task.status === 'DONE').length} max={tasks.length} />}
            {!items.length && <p>No tasks or milestones yet.</p>}
            {mineOnly && !visibleTasks.length && <p>No tasks assigned to you.</p>}
            {milestones.filter(item => !mineOnly || visibleTasks.some(task => task.milestoneId === item.id)).map(item => <article className="teamup-review-role" key={item.id}>
                <div className="teamup-section-head"><strong>{item.title}</strong><span>{progressLabel(tasks.filter(task => task.milestoneId === item.id))}</span></div>
                <p>Deadline: {formatDate(item.deadline)} · Cairo</p>
                {taskTable(visibleTasks.filter(task => task.milestoneId === item.id))}
                {!tasks.some(task => task.milestoneId === item.id) && <p>No tasks assigned to this milestone yet.</p>}
            </article>)}
            {visibleTasks.some(task => !task.milestoneId) && <><h3>Standalone tasks</h3>{taskTable(visibleTasks.filter(task => !task.milestoneId))}</>}
        </div>}
        {editing && <ActionDialog open className="teamup-work-dialog" busy={busy} onClose={() => !busy && setEditing(null)} icon={ListTodo}
            title="Update task status" description="Update progress on this project task."
            footer={<><Button type="button" variant="outline" className="action-dialog-cancel" disabled={busy} onClick={() => setEditing(null)}>Cancel</Button>
                <Button type="button" className="action-dialog-submit" disabled={busy || nextStatus === editing.status} onClick={saveStatus}>{busy ? 'Saving…' : 'Save status'}</Button></>}>
            <div className="grid gap-3">
                <div className="action-dialog-context"><h3>{editing.title}</h3><p>{project.title} · {editing.assigneeName}</p></div>
                <div className="action-dialog-field"><label htmlFor={`${formId}-status`}>Status</label><SearchableDropdown inlineMenu id={`${formId}-status`} value={nextStatus} onChange={setNextStatus} disabled={busy} allowEmpty={false} options={Object.entries(labels).map(([value, label]) => ({ value, label }))} /></div>
                {error && <p className="action-dialog-field-error" role="alert">{error}</p>}
            </div>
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

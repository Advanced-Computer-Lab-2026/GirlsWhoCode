import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ClipboardCheck, GraduationCap, Plus, Users, X } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/button.jsx';
import AcademicTermSelect from '../../components/ui/AcademicTermSelect.jsx';
import AdminDatePicker from '../../components/shared/AdminDatePicker.jsx';
import { showStepTransitionToast } from '../../components/shared/StepTransitionToast.jsx';
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
    AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '../../components/ui/alert-dialog.jsx';
import { CategoryPicker, ChipPicker } from './Inputs.jsx';
import { Empty, Field, LinkButton, State, Tags } from './shared.jsx';
import {
    base, categoryLabels, errorMessage, formatDate, fromCairoInput, interestSuggestions,
    roleSuggestions, skillSuggestions, teamUp, toCairoInput, useTeamUp,
} from './resources.js';

const steps = [
    ['Project Details', 'Give students a clear idea of what you’re building.'],
    ['Build Your Team', 'Choose the people and skills your project needs.'],
    ['Academic Requirements', 'Set any academic criteria for eligible teammates.'],
    ['Review & Publish', 'See what students will read before you publish.'],
];

function initialProject(project) {
    return {
        title: project?.title ?? '', description: project?.description ?? '', deadline: toCairoInput(project?.deadline),
        category: project?.category ?? '', termId: project?.termId ?? '', maxTeamSize: project?.maxTeamSize ?? 4,
        interests: project?.interests ?? [], majors: project?.criteria.majors ?? [],
        minimumSemester: project?.criteria.minimumSemester ?? '', completedCourses: project?.criteria.completedCourses ?? [],
        roles: project?.roles.map(({ id, title, openings, requiredSkills, preferredSkills }) =>
            ({ id, title, openings, requiredSkills, preferredSkills })) ?? [],
    };
}

const newRole = () => ({ title: '', openings: 1, requiredSkills: [], preferredSkills: [] });
const knownMajors = { CS: 'Computer Science', DMET: 'Digital Media Engineering and Technology' };

function AcademicRequirements({ form, update }) {
    const [refresh, setRefresh] = useState(0);
    const academic = useTeamUp('/academic-options', refresh);
    const courses = useTeamUp('/course-catalogue', refresh);
    const catalog = academic.loading || academic.error ? academic : courses;
    return <>
        <p>These criteria are optional. A student must meet every criterion you add to be academically eligible.</p>
        <State result={catalog} retry={() => setRefresh(value => value + 1)} label="Loading university catalogue" />
        {catalog.error && <p>You can leave criteria unrestricted or continue with your existing selections.</p>}
        <div className="teamup-fields">
            <ChipPicker label="Eligible majors" values={form.majors} onChange={value => update('majors', value)} custom={false}
                options={(academic.data?.majors ?? []).map(value => ({ value, label: knownMajors[value] ? `${knownMajors[value]} (${value})` : value }))}
                placeholder="Search university majors" disabled={!academic.data} />
            <Field label="Minimum semester"><select value={form.minimumSemester} onChange={event => update('minimumSemester', event.target.value)}
                disabled={!academic.data}>
                <option value="">Any semester</option>
                {[...new Set([...(academic.data?.semesters ?? []), ...(form.minimumSemester ? [Number(form.minimumSemester)] : [])])]
                    .sort((a, b) => a - b).map(value => <option key={value} value={value}>Semester {value}</option>)}
            </select></Field>
            <ChipPicker label="Completed courses" values={form.completedCourses} onChange={value => update('completedCourses', value)}
                options={courses.data ?? []} placeholder="Search by course code or name" custom={false} disabled={!courses.data} />
        </div>
        <div className="teamup-actions">
            <Button type="button" variant="outline" disabled={!form.majors.length && !form.completedCourses.length && !form.minimumSemester}
                onClick={() => { update('majors', []); update('minimumSemester', ''); update('completedCourses', []); }}>Leave unrestricted</Button>
        </div>
    </>;
}

function Review({ form, terms, goTo, accepted }) {
    const term = terms.find(item => item._id === form.termId);
    let deadline = '';
    try { deadline = formatDate(fromCairoInput(form.deadline)); } catch { /* The first step validates the deadline. */ }
    return <div className="teamup-preview">
        <section>
            <div className="teamup-section-head"><span className="teamup-category">{categoryLabels[form.category]}</span>
                <Button variant="ghost" type="button" onClick={() => goTo(0)}>Edit details</Button></div>
            <h3>{form.title}</h3><p className="teamup-description">{form.description}</p><Tags values={form.interests} />
            <dl className="teamup-definition"><div><dt>Academic term</dt><dd>{term?.label ?? [term?.season, term?.academicYear].filter(Boolean).join(' ')}</dd></div>
                <div><dt>Recruitment deadline</dt><dd>{deadline} · Cairo</dd></div></dl>
        </section>
        <section>
            <div className="teamup-section-head"><h3>Team and roles</h3><Button variant="ghost" type="button" onClick={() => goTo(1)}>Edit team</Button></div>
            <p>{form.maxTeamSize} total seats · {accepted} accepted · {Math.max(0, Number(form.maxTeamSize) - accepted)} recruitment positions</p>
            {!form.roles.length && <p>No roles listed.</p>}
            {form.roles.map((role, index) => <div className="teamup-review-role" key={index}>
                <strong>{role.title}</strong> <span>· {role.openings} role seats</span>
                <p>Required: {role.requiredSkills.join(', ') || 'None specified'}</p><p>Preferred: {role.preferredSkills.join(', ') || 'None specified'}</p>
            </div>)}
        </section>
        <section>
            <div className="teamup-section-head"><h3>Academic requirements</h3><Button variant="ghost" type="button" onClick={() => goTo(2)}>Edit criteria</Button></div>
            <dl className="teamup-definition"><div><dt>Majors</dt><dd>{form.majors.join(', ') || 'All majors'}</dd></div>
                <div><dt>Minimum semester</dt><dd>{form.minimumSemester || 'Any semester'}</dd></div>
                <div><dt>Completed courses</dt><dd>{form.completedCourses.join(', ') || 'None specified'}</dd></div></dl>
        </section>
    </div>;
}

function ProjectForm({ project, terms }) {
    const navigate = useNavigate();
    const [form, setForm] = useState(() => initialProject(project));
    const [step, setStep] = useState(0);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const [leave, setLeave] = useState(null);
    const pending = useRef(false);
    const heading = useRef(null);
    const cancelPath = project ? `${base}/projects/${project.id}` : `${base}/my-projects`;
    const dirty = JSON.stringify(form) !== JSON.stringify(initialProject(project));
    function requestLeave(path) {
        if (pending.current) return;
        if (dirty) setLeave(path);
        else navigate(path);
    }
    useEffect(() => {
        if (!dirty) return;
        const protect = event => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            const link = event.target.closest?.('a[href]');
            if (!link || link.origin !== window.location.origin || link.target || link.hasAttribute('download')) return;
            const destination = link.pathname + link.search + link.hash;
            if (destination === window.location.pathname + window.location.search + window.location.hash) return;
            event.preventDefault();
            if (!pending.current) setLeave(destination);
        };
        document.addEventListener('click', protect, true);
        return () => document.removeEventListener('click', protect, true);
    }, [dirty]);

    const update = (key, value) => setForm(previous => ({ ...previous, [key]: value }));
    const editRole = (index, key, value) => setForm(previous => ({ ...previous,
        roles: previous.roles.map((role, position) => index === position ? { ...role, [key]: value } : role) }));
    const setDeadline = (date, time) => update('deadline', date || time ? `${date}T${time}` : '');
    const [date = '', time = ''] = form.deadline.split('T');
    const ownerSeats = project ? project.maxTeamSize - project.remaining : 1;
    const positions = Math.max(0, Number(form.maxTeamSize) - ownerSeats);
    const allocated = form.roles.reduce((sum, role) => sum + Number(role.openings), 0);

    function goTo(next) {
        setMessage('');
        setStep(next);
        requestAnimationFrame(() => {
            heading.current?.focus({ preventScroll: true });
            heading.current?.scrollIntoView({ block: 'nearest' });
        });
    }
    async function next(event) {
        event.preventDefault();
        if (pending.current) return;
        setMessage('');
        try {
            if (step === 0) {
                if (!form.title.trim() || !form.description.trim() || !form.category || !form.termId) throw new Error('Enter a title and description, then select a category and academic term.');
                if (Date.parse(fromCairoInput(form.deadline)) <= Date.now() && (!project || form.deadline !== toCairoInput(project.deadline) && project.status !== 'CLOSED')) {
                    throw new Error('Choose a recruitment deadline in the future.');
                }
            }
            if (step === 1) {
                if (Number(form.maxTeamSize) < ownerSeats) throw new Error('The team size must include all accepted members.');
                if (form.roles.some(role => !role.title.trim() || Number(role.openings) > Number(form.maxTeamSize))) throw new Error('Give each role a title and keep its seats within the maximum team size.');
                if (new Set(form.roles.map(role => role.title.trim().toLowerCase())).size !== form.roles.length) throw new Error('Use a distinct title for each role.');
            }
            if (step < 3) {
                goTo(step + 1);
                return;
            }
            pending.current = true;
            setSaving(true);
            const { title, description, category, termId, deadline, maxTeamSize, roles, interests, majors, minimumSemester, completedCourses } = form;
            const saved = await teamUp(project ? `/projects/${project.id}` : '/projects', {
                method: project ? 'patch' : 'post', data: { title, description, category, termId,
                    deadline: project && deadline === toCairoInput(project.deadline) ? project.deadline : fromCairoInput(deadline),
                    maxTeamSize: Number(maxTeamSize), interests,
                    criteria: { majors, minimumSemester: minimumSemester ? Number(minimumSemester) : null, completedCourses },
                    roles: roles.map(role => ({ ...role, openings: Number(role.openings) })),
                },
            });
            showStepTransitionToast({ phase: 'complete', title: project ? 'Project updated' : 'Project published' });
            navigate(`${base}/projects/${saved.id}`);
        } catch (error) {
            setMessage(errorMessage(error));
        } finally {
            if (pending.current) { pending.current = false; setSaving(false); }
        }
    }

    return <div className="teamup-wizard">
        <ol className="teamup-milestones" aria-label="Project creation steps">
            {steps.map(([label], index) => <li key={label} data-step={index < step ? 'completed' : index === step ? 'current' : 'upcoming'} aria-current={index === step ? 'step' : undefined}>
                <span aria-hidden="true">{index < step ? <Check size={16} /> : index + 1}</span><strong>{label}</strong>
            </li>)}
        </ol>
        <form className="teamup-panel teamup-wizard-form" onSubmit={next}>
            <header className="teamup-wizard-heading">
                <span>{project ? 'Edit project' : 'Create project'} · Step {step + 1} of {steps.length}</span>
                <h2 ref={heading} tabIndex={-1}>{steps[step][0]}</h2><p>{steps[step][1]}</p>
            </header>
            <div className="teamup-wizard-body" role="region" aria-label={`${steps[step][0]} form content`}>
                {step === 0 && <>
                    <div className="teamup-fields">
                        <Field label="Project title"><input required maxLength={120} placeholder="e.g. Campus Garden Sensor Lab" value={form.title} onChange={event => update('title', event.target.value)} /></Field>
                        <div className="teamup-field"><span>Category</span><CategoryPicker value={form.category} onChange={value => update('category', value)} /></div>
                        <div className="teamup-field"><span>Academic term</span><AcademicTermSelect variant="field" terms={terms} value={form.termId} onChange={value => update('termId', value)} /></div>
                        <div className="teamup-deadline"><div className="teamup-field"><span>Recruitment date</span><AdminDatePicker value={date} onChange={event => setDeadline(event.target.value, time)} aria-label="Recruitment date" /></div>
                            <Field label="Time (Cairo)"><input required type="time" value={time} onChange={event => setDeadline(date, event.target.value)} /></Field></div>
                        <Field label="Description" hint="Describe the goal, what you’ll build, and what teammates can contribute."><textarea required rows={4} maxLength={6000}
                            placeholder="We’re building a sensor network for the campus garden. We’ll prototype a dashboard and test it on campus." value={form.description} onChange={event => update('description', event.target.value)} /></Field>
                    </div>
                    <ChipPicker label="Project interests" values={form.interests} onChange={value => update('interests', value)} options={interestSuggestions} placeholder="e.g. Robotics" />
                </>}
                {step === 1 && <>
                    <Field label="Maximum team size" hint={project ? 'Includes everyone already on the team.' : 'The project owner takes one seat.'}><input className="teamup-number" type="number" min={ownerSeats} max={100} required value={form.maxTeamSize} onChange={event => update('maxTeamSize', event.target.value)} /></Field>
                    <dl className="teamup-capacity"><div><dt>Owner seat</dt><dd>1</dd></div><div><dt>Accepted members</dt><dd>{ownerSeats}</dd></div>
                        <div><dt>Recruitment positions</dt><dd>{positions}</dd></div><div><dt>Listed role seats</dt><dd>{allocated}</dd></div>
                        {ownerSeats === 1 && <div><dt>Unallocated</dt><dd>{Math.max(0, positions - allocated)}</dd></div>}</dl>
                    {allocated > positions && <p className="teamup-tip"><Users size={17} aria-hidden="true" /> Listed role seats exceed the positions left. Roles can compete for the same positions. The team size still limits how many students can join.</p>}
                    {!form.roles.length && <p className="teamup-tip">Add a role such as Frontend Developer or Researcher. You can name a custom role for your project.</p>}
                    {form.roles.map((role, index) => <fieldset className="teamup-role-form" key={role.id ?? index}>
                        <legend>Role {index + 1}</legend>
                        <div className="teamup-fields">
                            <Field label="Role title"><input required value={role.title} list="teamup-role-suggestions" placeholder="e.g. Frontend Developer" maxLength={70} onChange={event => editRole(index, 'title', event.target.value)} /></Field>
                            <Field label="Role seats"><input required type="number" min={0} max={Math.min(99, Number(form.maxTeamSize))} value={role.openings} onChange={event => editRole(index, 'openings', event.target.value)} /></Field>
                            <ChipPicker label="Required skills" hint="Skills the role needs." values={role.requiredSkills} options={skillSuggestions} placeholder="e.g. React" onChange={value => editRole(index, 'requiredSkills', value)} />
                            <ChipPicker label="Preferred skills" hint="Useful skills a teammate can build on." values={role.preferredSkills} options={skillSuggestions} placeholder="e.g. Figma" onChange={value => editRole(index, 'preferredSkills', value)} />
                        </div>
                        <Button type="button" variant="ghost" onClick={() => update('roles', form.roles.filter((_, position) => position !== index))}><X aria-hidden="true" /> Remove role</Button>
                    </fieldset>)}
                    <datalist id="teamup-role-suggestions">{roleSuggestions.map(role => <option key={role} value={role} />)}</datalist>
                    <Button type="button" variant="outline" disabled={form.roles.length >= 25} onClick={() => update('roles', [...form.roles, newRole()])}><Plus aria-hidden="true" /> Add role</Button>
                </>}
                {step === 2 && <AcademicRequirements form={form} update={update} />}
                {step === 3 && <Review form={form} terms={terms} goTo={goTo} accepted={ownerSeats} />}
                {message && <p role="alert" className="teamup-error">{message}</p>}
            </div>
            <footer className="teamup-wizard-footer">
                <Button type="button" variant="outline" disabled={saving} onClick={() => step > 0 ? goTo(step - 1) : requestLeave(cancelPath)}>
                    {step > 0 && <ArrowLeft aria-hidden="true" />}{step > 0 ? 'Back' : 'Cancel'}
                </Button>
                <Button type="submit" disabled={saving}>
                    {saving ? 'Saving…' : step === 3 ? project ? 'Save changes' : 'Publish project' : `Continue to ${steps[step + 1][0]}`}
                    {step === 3 ? <ClipboardCheck aria-hidden="true" /> : step === 1 ? <GraduationCap aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
                </Button>
            </footer>
        </form>
        <AlertDialog open={Boolean(leave)} onOpenChange={open => { if (!open) setLeave(null); }}>
            <AlertDialogContent className="teamup-confirm"><AlertDialogHeader>
                <AlertDialogTitle>Leave this project?</AlertDialogTitle><AlertDialogDescription>Your unsaved project information will be discarded.</AlertDialogDescription>
            </AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Keep editing</AlertDialogCancel>
                <AlertDialogAction onClick={() => navigate(leave)}>Discard changes</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
        </AlertDialog>
    </div>;
}

export default function ProjectWizard({ editing = false }) {
    const { projectId } = useParams();
    const [refresh, setRefresh] = useState(0);
    const project = useTeamUp(editing ? `/projects/${projectId}` : null, refresh);
    const terms = useTeamUp('/terms', refresh);
    const result = project.error || project.loading ? project : terms;
    if (result.error || result.loading) return <State result={result} retry={() => setRefresh(refresh + 1)} label="Loading project form" />;
    if (editing && !project.data?.isOwner) return <Empty title="Only the owner can edit this project"><LinkButton to={base}>Back to Discover</LinkButton></Empty>;
    return <ProjectForm key={projectId ?? 'new'} project={project.data} terms={terms.data ?? []} />;
}

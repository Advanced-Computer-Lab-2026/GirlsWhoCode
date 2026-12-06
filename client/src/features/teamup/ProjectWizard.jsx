import { cloneElement, useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ClipboardCheck, GraduationCap, Plus, Users, X } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/button.jsx';
import AdminDatePicker from '../../components/shared/AdminDatePicker.jsx';
import { showStepTransitionToast } from '../../components/shared/StepTransitionToast.jsx';
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
    AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '../../components/ui/alert-dialog.jsx';
import { CategoryPicker, ChipPicker, TimePicker } from './Inputs.jsx';
import { Empty, LinkButton, State, Tags } from './shared.jsx';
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
        category: project?.category ?? '', maxTeamSize: project?.maxTeamSize ?? 4,
        interests: project?.interests ?? [], majors: project?.criteria.majors ?? [],
        minimumSemester: project?.criteria.minimumSemester ?? '', completedCourses: project?.criteria.completedCourses ?? [],
        roles: project?.roles.map(({ id, title, openings, requiredSkills, preferredSkills }) =>
            ({ id, title, openings, requiredSkills, preferredSkills })) ?? [],
    };
}

const newRole = () => ({ title: '', openings: 1, requiredSkills: [], preferredSkills: [] });
const knownMajors = { CS: 'Computer Science', DMET: 'Digital Media Engineering and Technology' };

function InlineError({ id, error }) {
    return error ? <small id={id} className="teamup-error" role="alert">{error}</small> : null;
}

function Field({ label, hint, children, required = false, error }) {
    const id = useId();
    return <div className="teamup-field">
        <label htmlFor={id}>{label}{required && <span className="teamup-required" aria-hidden="true"> *</span>}</label>
        {cloneElement(children, { id, required, 'aria-invalid': Boolean(error),
            'aria-describedby': [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined })}
        <InlineError id={`${id}-error`} error={error} />
        {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>;
}

function validateProject(form, project, ownerSeats) {
    const errors = {};
    const checkText = (key, value, label, max) => {
        if (!value.trim()) errors[key] = `Enter ${label}.`;
        else if (value.trim().length > max) errors[key] = `Use at most ${max} characters.`;
    };
    const checkTags = (key, values) => {
        if (values.length > 25 || values.some(value => !value.trim() || value.trim().length > 70))
            errors[key] = 'Use up to 25 entries, each between 1 and 70 characters.';
    };
    checkText('title', form.title, 'a project title', 120);
    checkText('description', form.description, 'a description', 6000);
    if (!Object.hasOwn(categoryLabels, form.category)) errors.category = 'Select a category.';
    const [date, time] = form.deadline.split('T');
    if (!date) errors.date = 'Select a recruitment date.';
    if (!time) errors.time = 'Enter a recruitment time.';
    if (date && time) {
        try {
            const deadline = fromCairoInput(form.deadline);
            if (Date.parse(deadline) <= Date.now() && (!project || form.deadline !== toCairoInput(project.deadline) && project.status !== 'CLOSED'))
                errors.time = 'Choose a recruitment deadline in the future.';
        } catch { errors.time = 'Choose a valid Cairo date and time.'; }
    }
    checkTags('interests', form.interests);
    const size = Number(form.maxTeamSize);
    if (form.maxTeamSize === '' || !Number.isInteger(size) || size < ownerSeats || size > 100)
        errors.maxTeamSize = `Enter a whole number between ${ownerSeats} and 100.`;
    const names = form.roles.map(role => role.title.trim().toLowerCase());
    if (form.roles.length > 25) errors.roles = 'Add at most 25 roles.';
    form.roles.forEach((role, index) => {
        const key = `roles.${index}`;
        checkText(`${key}.title`, role.title, 'a role title', 70);
        if (names[index] && names.filter(name => name === names[index]).length > 1)
            errors[`${key}.title`] = 'Use a distinct title for each role.';
        const seats = Number(role.openings);
        if (role.openings === '' || !Number.isInteger(seats) || seats < 0 || seats > 99 || seats > size)
            errors[`${key}.openings`] = 'Enter a whole number from 0 to 99, within the maximum team size.';
        checkTags(`${key}.requiredSkills`, role.requiredSkills);
        checkTags(`${key}.preferredSkills`, role.preferredSkills);
    });
    checkTags('majors', form.majors);
    checkTags('completedCourses', form.completedCourses);
    if (form.minimumSemester !== '' && (!Number.isInteger(Number(form.minimumSemester)) || Number(form.minimumSemester) < 1 || Number(form.minimumSemester) > 50))
        errors.minimumSemester = 'Select a valid semester.';
    return errors;
}

function errorStep(key) {
    if (['title', 'description', 'category', 'date', 'time', 'interests'].includes(key)) return 0;
    if (key === 'maxTeamSize' || key === 'roles' || key.startsWith('roles.')) return 1;
    return 2;
}

function serverErrorKey(field = '') {
    const key = field.replace(/^body\./, '').replace(/^criteria\./, '');
    if (key === 'deadline') return 'time';
    if (/^roles\.\d+\.(title|openings|requiredSkills|preferredSkills)(\.|$)/.test(key)) return key.split('.').slice(0, 3).join('.');
    if (key.startsWith('roles')) return 'roles';
    const root = key.split('.')[0];
    return ['title', 'description', 'category', 'maxTeamSize', 'interests', 'majors', 'minimumSemester', 'completedCourses'].includes(root) ? root : null;
}

function AcademicRequirements({ form, update, errors }) {
    const [refresh, setRefresh] = useState(0);
    const academic = useTeamUp('/academic-options', refresh);
    const courses = useTeamUp('/course-catalogue', refresh);
    const catalog = academic.loading || academic.error ? academic : courses;
    return <>
        <p>These criteria are optional. A student must meet every criterion you add to be academically eligible.</p>
        <State result={catalog} retry={() => setRefresh(value => value + 1)} label="Loading university catalogue" />
        {catalog.error && <p>You can leave criteria unrestricted or continue with your existing selections.</p>}
        <div className="teamup-fields">
            <ChipPicker label="Eligible majors" error={errors.majors} values={form.majors} onChange={value => update('majors', value)} custom={false}
                options={(academic.data?.majors ?? []).map(value => ({ value, label: knownMajors[value] ? `${knownMajors[value]} (${value})` : value }))}
                placeholder="Search university majors" disabled={!academic.data} />
            <Field label="Minimum semester" error={errors.minimumSemester}><select value={form.minimumSemester} onChange={event => update('minimumSemester', event.target.value)}
                disabled={!academic.data}>
                <option value="">Any semester</option>
                {[...new Set([...(academic.data?.semesters ?? []), ...(form.minimumSemester ? [Number(form.minimumSemester)] : [])])]
                    .sort((a, b) => a - b).map(value => <option key={value} value={value}>Semester {value}</option>)}
            </select></Field>
            <ChipPicker label="Completed courses" error={errors.completedCourses} values={form.completedCourses} onChange={value => update('completedCourses', value)}
                options={courses.data ?? []} placeholder="Search by course code or name" custom={false} disabled={!courses.data} />
        </div>
        <div className="teamup-actions">
            <Button type="button" variant="outline" disabled={!form.majors.length && !form.completedCourses.length && !form.minimumSemester}
                onClick={() => { update('majors', []); update('minimumSemester', ''); update('completedCourses', []); }}>Leave unrestricted</Button>
        </div>
    </>;
}

function Review({ form, goTo, accepted }) {
    let deadline = '';
    try { deadline = formatDate(fromCairoInput(form.deadline)); } catch { /* The first step validates the deadline. */ }
    return <div className="teamup-preview">
        <section>
            <div className="teamup-section-head"><span className="teamup-category">{categoryLabels[form.category]}</span>
                <Button variant="ghost" type="button" onClick={() => goTo(0)}>Edit details</Button></div>
            <h3>{form.title}</h3><p className="teamup-description">{form.description}</p><Tags values={form.interests} />
            <dl className="teamup-definition">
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

function ProjectForm({ project }) {
    const navigate = useNavigate();
    const [form, setForm] = useState(() => initialProject(project));
    const [step, setStep] = useState(0);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const [errors, setErrors] = useState({});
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

    const update = (key, value) => {
        setForm(previous => ({ ...previous, [key]: value }));
        setErrors(previous => Object.fromEntries(Object.entries(previous).filter(([field]) =>
            field !== key && !field.startsWith(key + '.') && !(key === 'deadline' && ['date', 'time'].includes(field)))));
    };
    const editRole = (index, key, value) => {
        setForm(previous => ({ ...previous,
            roles: previous.roles.map((role, position) => index === position ? { ...role, [key]: value } : role) }));
        setErrors(previous => Object.fromEntries(Object.entries(previous).filter(([field]) =>
            field !== `roles.${index}.${key}` && !(key === 'title' && /^roles\.\d+\.title$/.test(field)))));
    };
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
            const invalid = Object.fromEntries(Object.entries(validateProject(form, project, ownerSeats))
                .filter(([key]) => step === 3 || errorStep(key) === step));
            setErrors(previous => step === 3 ? invalid : { ...Object.fromEntries(Object.entries(previous).filter(([key]) => errorStep(key) !== step)), ...invalid });
            if (Object.keys(invalid).length) {
                const target = Math.min(...Object.keys(invalid).map(errorStep));
                if (target !== step) goTo(target);
                requestAnimationFrame(() => {
                    const field = document.querySelector('.teamup-wizard-form [aria-invalid="true"]') ?? document.querySelector('.teamup-wizard-form .teamup-error');
                    field?.focus?.({ preventScroll: true });
                    field?.scrollIntoView({ block: 'nearest' });
                });
                return;
            }
            if (step < 3) {
                goTo(step + 1);
                return;
            }
            pending.current = true;
            setSaving(true);
            const { title, description, category, deadline, maxTeamSize, roles, interests, majors, minimumSemester, completedCourses } = form;
            const saved = await teamUp(project ? `/projects/${project.id}` : '/projects', {
                method: project ? 'patch' : 'post', data: { title, description, category,
                    deadline: project && deadline === toCairoInput(project.deadline) ? project.deadline : fromCairoInput(deadline),
                    maxTeamSize: Number(maxTeamSize), interests,
                    criteria: { majors, minimumSemester: minimumSemester ? Number(minimumSemester) : null, completedCourses },
                    roles: roles.map(role => ({ ...role, openings: Number(role.openings) })),
                },
            });
            showStepTransitionToast({ phase: 'complete', title: project ? 'Project updated' : 'Project published' });
            navigate(`${base}/projects/${saved.id}`, { state: { fromOwned: true } });
        } catch (error) {
            const details = error?.response?.data?.error;
            const mapped = {};
            const general = [];
            for (const issue of details?.errors ?? []) {
                const key = serverErrorKey(issue.field);
                if (key) mapped[key] = [mapped[key], issue.message].filter(Boolean).join(' ');
                else general.push(issue.message);
            }
            if (!details?.errors?.length) {
                const message = errorMessage(error);
                const key = /recruitment deadline/i.test(message) ? 'time'
                    : /team size cannot be smaller/i.test(message) ? 'maxTeamSize'
                    : /role seats|role does not belong|roles occupied/i.test(message) ? 'roles' : null;
                if (key) mapped[key] = message;
                else general.push(message);
            }
            if (Object.keys(mapped).length) {
                setErrors(mapped);
                goTo(Math.min(...Object.keys(mapped).map(errorStep)));
            }
            setMessage(general.join(' '));
        } finally {
            if (pending.current) { pending.current = false; setSaving(false); }
        }
    }

    return <div className="teamup-wizard">
        <section className="scheduling-stepper teamup-project-stepper" aria-label="Project creation progress">
            <ol className="scheduling-stepper__list" aria-label="Project creation steps">
                {steps.map(([label], index) => {
                    const completed = index < step;
                    const current = index === step;
                    return <li key={label} className="scheduling-stepper__item">
                        <div className={`scheduling-stepper__button${current ? ' is-active' : completed ? ' is-completed' : ''}`} aria-current={current ? 'step' : undefined}>
                            <span className="scheduling-stepper__circle" aria-hidden="true">
                                {completed ? <Check size={17} strokeWidth={2.5} /> : index + 1}
                            </span>
                            <span className="scheduling-stepper__label">{label}{completed && <span className="sr-only"> — completed</span>}</span>
                        </div>
                        {index < steps.length - 1 && <span aria-hidden="true" className={`scheduling-stepper__connector${completed ? ' is-completed' : ''}`} />}
                    </li>;
                })}
            </ol>
        </section>
        <form className="teamup-panel teamup-wizard-form" onSubmit={next} noValidate>
            <header className="teamup-wizard-heading">
                <span>{project ? 'Edit project' : 'Create project'} · Step {step + 1} of {steps.length}</span>
                <h2 ref={heading} tabIndex={-1}>{steps[step][0]}</h2><p>{steps[step][1]}</p>
            </header>
            <div className="teamup-wizard-body" role="region" aria-label={`${steps[step][0]} form content`}>
                {step < 2 && <small className="teamup-required-note"><span className="teamup-required">*</span> Required fields</small>}
                {step === 0 && <>
                    <div className="teamup-fields">
                        <Field label="Project title" required error={errors.title}><input required maxLength={120} placeholder="e.g. Campus Garden Sensor Lab" value={form.title} onChange={event => update('title', event.target.value)} /></Field>
                        <Field label="Category" required error={errors.category}><CategoryPicker value={form.category} onChange={value => update('category', value)} /></Field>
                        <div className="teamup-deadline"><Field label="Recruitment date" required error={errors.date}><AdminDatePicker value={date} onChange={event => setDeadline(event.target.value, time)} aria-label="Recruitment date" /></Field>
                            <Field label="Time (Cairo)" required error={errors.time}><TimePicker label="Time (Cairo)" value={time} onChange={value => setDeadline(date, value)} /></Field></div>
                        <Field label="Description" required error={errors.description} hint="Describe the goal, what you’ll build, and what teammates can contribute."><textarea required rows={4} maxLength={6000}
                            placeholder="We’re building a sensor network for the campus garden. We’ll prototype a dashboard and test it on campus." value={form.description} onChange={event => update('description', event.target.value)} /></Field>
                    </div>
                    <ChipPicker inlineTags label="Project interests" error={errors.interests} values={form.interests} onChange={value => update('interests', value)} options={interestSuggestions} placeholder="e.g. Robotics" />
                </>}
                {step === 1 && <>
                    <Field label="Maximum team size" required error={errors.maxTeamSize} hint={project ? 'Includes everyone already on the team.' : 'The project owner takes one seat.'}><input className="teamup-number" type="number" min={ownerSeats} max={100} required value={form.maxTeamSize} onChange={event => update('maxTeamSize', event.target.value)} /></Field>
                    <dl className="teamup-capacity"><div><dt>Owner seat</dt><dd>1</dd></div><div><dt>Accepted members</dt><dd>{ownerSeats}</dd></div>
                        <div><dt>Recruitment positions</dt><dd>{positions}</dd></div><div><dt>Listed role seats</dt><dd>{allocated}</dd></div>
                        {ownerSeats === 1 && <div><dt>Unallocated</dt><dd>{Math.max(0, positions - allocated)}</dd></div>}</dl>
                    {allocated > positions && <p className="teamup-tip"><Users size={17} aria-hidden="true" /> Listed role seats exceed the positions left. Roles can compete for the same positions. The team size still limits how many students can join.</p>}
                    {!form.roles.length && <p className="teamup-tip">Add a role such as Frontend Developer or Researcher. You can name a custom role for your project.</p>}
                    {form.roles.map((role, index) => <fieldset className="teamup-role-form" key={role.id ?? index}>
                        <legend>Role {index + 1}</legend>
                        <div className="teamup-fields">
                            <Field label="Role title" required error={errors[`roles.${index}.title`]}><input required value={role.title} list="teamup-role-suggestions" placeholder="e.g. Frontend Developer" maxLength={70} onChange={event => editRole(index, 'title', event.target.value)} /></Field>
                            <Field label="Role seats" required error={errors[`roles.${index}.openings`]}><input required type="number" min={0} max={Math.min(99, Number(form.maxTeamSize))} value={role.openings} onChange={event => editRole(index, 'openings', event.target.value)} /></Field>
                            <ChipPicker label="Required skills" error={errors[`roles.${index}.requiredSkills`]} hint="Skills the role needs." values={role.requiredSkills} options={skillSuggestions} placeholder="e.g. React" onChange={value => editRole(index, 'requiredSkills', value)} />
                            <ChipPicker label="Preferred skills" error={errors[`roles.${index}.preferredSkills`]} hint="Useful skills a teammate can build on." values={role.preferredSkills} options={skillSuggestions} placeholder="e.g. Figma" onChange={value => editRole(index, 'preferredSkills', value)} />
                        </div>
                        <Button type="button" variant="ghost" onClick={() => update('roles', form.roles.filter((_, position) => position !== index))}><X aria-hidden="true" /> Remove role</Button>
                    </fieldset>)}
                    <InlineError error={errors.roles} />
                    <datalist id="teamup-role-suggestions">{roleSuggestions.map(role => <option key={role} value={role} />)}</datalist>
                    <Button type="button" variant="outline" disabled={form.roles.length >= 25} onClick={() => update('roles', [...form.roles, newRole()])}><Plus aria-hidden="true" /> Add role</Button>
                </>}
                {step === 2 && <AcademicRequirements form={form} update={update} errors={errors} />}
                {step === 3 && <Review form={form} goTo={goTo} accepted={ownerSeats} />}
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
    const result = project;
    if (result.error || result.loading) return <State result={result} retry={() => setRefresh(refresh + 1)} label="Loading project form" />;
    if (editing && !project.data?.isOwner) return <Empty title="Only the owner can edit this project"><LinkButton to={base}>Back to Discover</LinkButton></Empty>;
    return <ProjectForm key={projectId ?? 'new'} project={project.data} />;
}

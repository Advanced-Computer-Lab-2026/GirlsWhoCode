import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../../components/ui/alert-dialog.jsx';
import { CalendarDays, Check, Eye, Lock, Plus, ShieldCheck, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../../components/ui/dialog.jsx';
import { Button } from '../../components/ui/button.jsx';
import { useAuth } from '../../context/useAuth.js';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/table.jsx';
import campus from './winter-campus.jpg';
import { profilePresentation } from '../profile/profilePresentation.js';
import ProfilePicture from '../profile/ProfilePicture.jsx';
import { ChipPicker } from './Inputs.jsx';
import { Field, LinkButton, Panel, State, SuccessMark, Tags } from './shared.jsx';
import { base, errorMessage, interestSuggestions, profileProgress, roleSuggestions, skillSuggestions, teamUp, useTeamUp, weekdays } from './resources.js';

const empty = { skills: [], experience: '', interests: [], preferredRoles: [], recruiting: false, discoverable: false, availability: [] };

function PrivacySwitch({ title, description, checked, onChange }) {
    return <label className="teamup-switch-row">
        <span><strong>{title}</strong><small>{description}</small></span>
        <input type="checkbox" role="switch" aria-label={title} checked={checked} onChange={event => onChange(event.target.checked)} />
        <span className="teamup-switch-track" aria-hidden="true" />
    </label>;
}

function ProfileForm({ profile, onSaved }) {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [form, setForm] = useState(profile);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const pending = useRef(false);
    const [leave, setLeave] = useState('');
    const dirty = JSON.stringify(form) !== JSON.stringify(profile);
    useEffect(() => {
        if (!dirty) return;
        const intercept = event => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            const link = event.target.closest?.('a[href]');
            if (!link || link.origin !== window.location.origin || link.href === window.location.href || link.target || link.hasAttribute('download')) return;
            event.preventDefault();
            if (!pending.current) setLeave(link.pathname + link.search + link.hash);
        };
        const beforeUnload = event => { event.preventDefault(); event.returnValue = ''; };
        document.addEventListener('click', intercept, true);
        window.addEventListener('beforeunload', beforeUnload);
        return () => {
            document.removeEventListener('click', intercept, true);
            window.removeEventListener('beforeunload', beforeUnload);
        };
    }, [dirty]);
    const progress = profileProgress(form);
    const completed = progress.filter(field => field.complete).length;
    const update = (key, value) => {
        setForm(previous => ({ ...previous, [key]: value }));
    };
    const updateWindow = (index, key, value) => update('availability',
        form.availability.map((window, position) => index === position ? { ...window, [key]: value } : window));
    const invalidWindow = form.availability.findIndex(({ start, end }) => start && end && start >= end);
    async function save(event) {
        event.preventDefault();
        if (pending.current) return;
        setMessage('');
        if (invalidWindow >= 0) {
            setMessage(`Time window ${invalidWindow + 1} must end after it starts.`);
            return;
        }
        pending.current = true;
        setSaving(true);
        try {
            const updated = await teamUp('/profile/me', { method: 'put', data: form });
            onSaved(updated);
        } catch (error) {
            setMessage(errorMessage(error));
        } finally {
            pending.current = false;
            setSaving(false);
        }
    }
    return <><form className="teamup-profile" onSubmit={save}>
        <aside className="teamup-panel teamup-profile-aside" aria-label="Profile progress">
            <span className="teamup-profile-avatar" data-profile-picture={user?.profilePicture ? true : undefined}>
                <ProfilePicture picture={user?.profilePicture}>{user?.fullName?.trim()?.[0]?.toUpperCase() ?? 'S'}</ProfilePicture>
            </span>
            <h2>{user?.fullName ?? 'My collaboration profile'}</h2>
            <p>{completed} of {progress.length} profile sections complete</p>
            <progress value={completed} max={progress.length} aria-label="Collaboration profile completion" />
            <ul className="teamup-profile-checklist">{progress.map(field => <li key={field.label} data-complete={field.complete}>
                <span aria-hidden="true">{field.complete ? <Check size={14} /> : '○'}</span>{field.label}
                <span className="sr-only">{field.complete ? 'Complete' : 'Incomplete'}</span>
            </li>)}</ul>
            <p className="teamup-muted">Profile completion and discoverability are separate. You decide whether other students can find you.</p>
        </aside>
        <div className="teamup-panel teamup-profile-main" role="region" aria-label="Collaboration profile fields">
            <div className="teamup-profile-section">
                <h2>My collaboration profile</h2>
                <p>Tell teams what you can bring and what you’d like to work on. Every section is optional.</p>
                <div className="teamup-fields">
                    <ChipPicker label="Technical skills" values={form.skills} onChange={value => update('skills', value)} options={skillSuggestions} placeholder="e.g. Python or Git" />
                    <ChipPicker label="Preferred roles" values={form.preferredRoles} onChange={value => update('preferredRoles', value)} options={roleSuggestions} placeholder="e.g. Researcher" />
                    <ChipPicker label="Interests" values={form.interests} onChange={value => update('interests', value)} options={interestSuggestions} placeholder="e.g. Sustainability" />
                    <Field label="Previous project experience" hint="Self-reported experience. Your verified academic records stay private.">
                        <textarea rows={4} maxLength={4000} placeholder="What did your team build? What was your role, and what did you contribute?"
                            value={form.experience} onChange={event => update('experience', event.target.value)} />
                    </Field>
                </div>
            </div>
            <div className="teamup-profile-section">
                <h3><ShieldCheck size={19} aria-hidden="true" /> Recruitment and privacy</h3>
                <PrivacySwitch title="Available to join projects" description="Tell project owners whether you’re open to taking on a new project."
                    checked={form.recruiting} onChange={value => update('recruiting', value)} />
                <PrivacySwitch title="Discoverable by eligible project owners" description="Eligible owners can see your name, skills, preferred roles, self-reported experience, and recruitment status."
                    checked={form.discoverable} onChange={value => update('discoverable', value)} />
                <p className="teamup-muted">Your grades, private records, and individual timetable stay private.</p>
            </div>
            <div className="teamup-profile-section">
                <h3><CalendarDays size={19} aria-hidden="true" /> Weekly meeting availability</h3>
                <p>Choose when you can meet in Cairo time. TeamUp checks these windows against your authorized academic schedule and confirmed meetings.</p>
                {!form.availability.length && <p className="teamup-muted">No time windows added. Your meeting availability will be unknown.</p>}
                {form.availability.map((window, index) => ({ window, index })).sort((a, b) => a.window.day - b.window.day || a.window.start.localeCompare(b.window.start))
                    .map(({ window, index }) => <div className="teamup-window" key={index}>
                        <Field label="Day"><select value={window.day} onChange={event => updateWindow(index, 'day', Number(event.target.value))}>{weekdays.map((day, position) => <option key={day} value={position + 1}>{day}</option>)}</select></Field>
                        <Field label="From"><input type="time" required value={window.start} onChange={event => updateWindow(index, 'start', event.target.value)} /></Field>
                        <Field label="Until"><input type="time" required value={window.end} aria-invalid={Boolean(window.start && window.end && window.start >= window.end)} onChange={event => updateWindow(index, 'end', event.target.value)} /></Field>
                        <Button type="button" variant="ghost" size="icon" aria-label={`Remove availability window ${index + 1}`}
                            onClick={() => update('availability', form.availability.filter((_, position) => position !== index))}><X aria-hidden="true" /></Button>
                    </div>)}
                <Button type="button" variant="outline" disabled={form.availability.length >= 42}
                    onClick={() => update('availability', [...form.availability, { day: 1, start: '', end: '' }])}><Plus aria-hidden="true" /> Add time window</Button>
            </div>
            <footer id="teamup-profile-save" className="teamup-profile-section teamup-save-bar">
                <div>{message && <p role="alert" className="teamup-error">{message}</p>}</div>
                <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save collaboration profile'}</Button>
            </footer>
        </div>
    </form>
        <AlertDialog open={Boolean(leave)} onOpenChange={open => { if (!open) setLeave(''); }}>
            <AlertDialogContent className="teamup-confirm"><AlertDialogHeader>
                <AlertDialogTitle>Discard profile changes?</AlertDialogTitle>
                <AlertDialogDescription>Your unsaved collaboration profile edits will be lost if you leave.</AlertDialogDescription>
            </AlertDialogHeader><AlertDialogFooter>
                <AlertDialogCancel>Keep editing</AlertDialogCancel><AlertDialogAction onClick={() => navigate(leave)}>Discard changes</AlertDialogAction>
            </AlertDialogFooter></AlertDialogContent>
        </AlertDialog>
    </>;
}

const declaredTime = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
const clockText = value => declaredTime.format(new Date(`2000-01-01T${value}:00Z`));

function ProfileSummary({ profile, onEdit, heading }) {
    const { user } = useAuth();
    const account = profilePresentation(user);
    const sections = profileProgress(profile);
    const completed = sections.filter(section => section.complete).length;
    const windows = [...profile.availability].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
    const PrivacyIcon = profile.discoverable ? Eye : Lock;
    return <div className="teamup-profile teamup-profile-summary">
        <aside className="teamup-panel teamup-profile-aside teamup-summary-aside" aria-label="Profile overview">
            <div className="teamup-summary-identity">
                <img className="teamup-summary-cover" src={campus} alt="" />
                <span className="teamup-profile-avatar" data-profile-picture={user?.profilePicture ? true : undefined}>
                    <ProfilePicture picture={user?.profilePicture}>{account.initials}</ProfilePicture>
                </span>
                <h2 ref={heading} tabIndex={-1}>{account.name}</h2>
                <p className="teamup-muted">{account.role} · GUC</p>
            </div>
            <div className="teamup-summary-block teamup-formation">
                <span className="teamup-muted">Profile completeness</span>
                <strong className="teamup-summary-percent">{Math.round(completed / sections.length * 100)}%</strong>
                <progress aria-label="Collaboration profile completion" value={completed} max={sections.length} />
                <span className="teamup-muted">{completed} of {sections.length} sections complete</span>
            </div>
            <div className="teamup-summary-block">
                <p className="teamup-muted">Profile visibility</p>
                <span className="teamup-inline"><PrivacyIcon size={16} aria-hidden="true" />{profile.discoverable ? 'Discoverable' : 'Private'}</span>
                <p className="teamup-muted">Recruitment availability</p>
                <span className="teamup-status" data-status={profile.recruiting ? 'AVAILABLE' : 'UNAVAILABLE'}>
                    {profile.recruiting ? 'Available to collaborate' : 'Not available'}
                </span>
            </div>
            <Button className="w-full" onClick={onEdit}>Edit profile</Button>
        </aside>
        <Panel className="teamup-summary-details">
            <header className="teamup-summary-section">
                <h2>Collaboration details</h2>
                <p className="teamup-muted">Your skills, interests and project preferences.</p>
            </header>
            {[
                ['Technical skills', profile.skills],
                ['Preferred roles', profile.preferredRoles],
                ['Interests', profile.interests],
            ].map(([label, values]) => <section className="teamup-summary-section teamup-summary-field" key={label}>
                <h3>{label}</h3>
                {values.length ? <Tags values={values} /> : <p className="teamup-muted">None added yet.</p>}
            </section>)}
            <section className="teamup-summary-section">
                <h3>Previous experience</h3>
                <small className="teamup-muted">Self-reported experience</small>
                <p className="teamup-description">{profile.experience || 'No experience added yet.'}</p>
            </section>
            <section className="teamup-summary-section">
                <div className="teamup-section-head"><h3>Weekly availability</h3><small className="teamup-muted">Cairo time</small></div>
                {windows.length ? <div className="teamup-summary-table" tabIndex={0} role="region" aria-label="Weekly availability (Cairo time)">
                    <Table aria-label="Declared weekly availability">
                        <TableHeader><TableRow><TableHead>Day</TableHead><TableHead>Available time</TableHead></TableRow></TableHeader>
                        <TableBody>{windows.map(({ day, start, end }, index) => <TableRow key={index}>
                            <TableCell>{weekdays[day - 1]}</TableCell>
                            <TableCell>{clockText(start)} – {clockText(end)}</TableCell>
                        </TableRow>)}</TableBody>
                    </Table>
                </div> : <p className="teamup-muted">No declared time windows.</p>}
                <p className="teamup-muted">Declared availability, not confirmed meetings.</p>
            </section>
        </Panel>
        <Panel className="teamup-summary-privacy">
            <ShieldCheck size={17} aria-hidden="true" />
            <p>{profile.discoverable
                ? 'Eligible owners can see your name, skills, preferred roles, self-reported experience and recruitment status.'
                : 'Your profile stays out of recruitment recommendations.'} Grades, academic records and individual schedules stay private.</p>
        </Panel>
    </div>;
}

export default function ProfilePage() {
    const [refresh, setRefresh] = useState(0);
    const [editing, setEditing] = useState(false);
    const [saved, setSaved] = useState(null);
    const [success, setSuccess] = useState(false);
    const heading = useRef(null);
    const result = useTeamUp('/profile/me', refresh);
    if (result.loading || result.error) return <State result={result} retry={() => setRefresh(refresh + 1)} label="Loading your collaboration profile" />;
    const profile = saved ?? result.data;
    if (editing || !profile) return <ProfileForm profile={profile ?? empty} onSaved={updated => {
        setSaved(updated);
        setEditing(false);
        setSuccess(true);
    }} />;
    return <>
        <ProfileSummary profile={profile} onEdit={() => setEditing(true)} heading={heading} />
        <Dialog open={success} onOpenChange={setSuccess}>
            <DialogContent className="teamup-profile-success" finalFocus={heading}>
                <SuccessMark />
                <DialogTitle>You're all set!</DialogTitle>
                <DialogDescription>Your collaboration profile has been successfully saved.</DialogDescription>
                <p>You're one step closer to finding your next great team.</p>
                <div className="teamup-actions"><Button variant="outline" onClick={() => setSuccess(false)}>View my profile</Button>
                    <LinkButton to={base} variant="default">Discover projects</LinkButton></div>
            </DialogContent>
        </Dialog>
    </>;
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, CircleAlert, Check, Code2, FolderKanban, GraduationCap, Lightbulb, Trophy, UserRound, Users } from 'lucide-react';
import { Button } from '../../components/ui/button.jsx';
import { TeamUpSkeleton } from './TeamUpSkeletons.jsx';
import { ActionDialog } from '../../components/shared/ActionDialog.jsx';
import { base, categoryLabels, formatDate } from './resources.js';

export function LinkButton({ to, state, children, variant = 'outline' }) {
    return <Button variant={variant} nativeButton={false} render={<Link to={to} state={state} />}>{children}</Button>;
}

export function Panel({ children, className = '' }) {
    return <section className={`teamup-panel ${className}`}>{children}</section>;
}

export function State({ result, retry, label = 'Loading TeamUp', skeleton, ...skeletonOptions }) {
    if (result.loading) return <TeamUpSkeleton kind={skeleton} label={label} {...skeletonOptions} />;
    if (result.error) return <Panel><p role="alert" className="teamup-error">{result.error}</p>
        {retry && <Button variant="outline" onClick={retry}>Try again</Button>}</Panel>;
    return null;
}

export function Empty({ title, children }) {
    return <Panel className="teamup-empty"><h2>{title}</h2>{children}</Panel>;
}

export function Field({ label, hint, children }) {
    return <label className="teamup-field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export function Tags({ values = [] }) {
    return values.length > 0 && <ul className="teamup-tags">{values.map((value, index) => <li key={`${index}-${value}`}>{value}</li>)}</ul>;
}

export function Confirm({ button, title, description, onConfirm, busy, open: controlledOpen, onOpenChange,
    cancelLabel = 'Keep current', icon = CircleAlert, children }) {
    const [localOpen, setLocalOpen] = useState(false);
    const open = controlledOpen ?? localOpen;
    const setOpen = onOpenChange ?? setLocalOpen;
    const close = () => { if (!busy) setOpen(false); };
    return <>
        {controlledOpen === undefined && <Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(true)}>{button}</Button>}
        <ActionDialog open={open} onClose={close} busy={busy} title={title} description={description}
            icon={icon} className="teamup-confirmation-dialog" footer={<>
                <Button type="button" variant="outline" className="action-dialog-cancel" disabled={busy} onClick={close}>{cancelLabel}</Button>
                <Button type="button" className="action-dialog-submit" disabled={busy} onClick={() => { setOpen(false); onConfirm(); }}>{button}</Button>
            </>}>{children}</ActionDialog>
    </>;
}

const categoryIcons = { ACADEMIC: GraduationCap, COMPETITION: Trophy, HACKATHON: Code2, PERSONAL: Lightbulb };
export function CategoryIcon({ category, size = 24 }) {
    const Icon = categoryIcons[category] ?? FolderKanban;
    return <Icon size={size} aria-hidden="true" />;
}

export function CategoryArt({ category }) {
    return <div className="teamup-category-art" data-category={category} aria-hidden="true">
        <span>✦</span><div><CategoryIcon category={category} size={34} /></div><span>✧</span>
    </div>;
}

export function ProjectStatus({ status }) {
    const labels = { OPEN: 'Recruiting', CLOSED: 'Closed', EXPIRED: 'Expired', FULL: 'Team full', NO_VACANCIES: 'No vacant roles' };
    return <span className="teamup-status" data-status={status}>{labels[status] ?? status}</span>;
}

export function Formation({ accepted, maximum, initials }) {
    if (!Number.isInteger(accepted) || !Number.isInteger(maximum) || maximum < 1) return null;
    return <div className="teamup-formation"><span>Team formation — {accepted} of {maximum} members</span>
        <progress aria-label="Team formation" value={accepted} max={maximum} />
        {initials && <div className="teamup-roster" aria-hidden="true">
            {initials.map((value, index) => <span key={index}>{value || <UserRound size={14} />}</span>)}
            {Array.from({ length: Math.min(8 - initials.length, Math.max(0, maximum - accepted)) }, (_, index) =>
                <span className="teamup-roster-vacant" key={index}><UserRound size={14} /></span>)}
        </div>}
    </div>;
}

export function SuccessMark() {
    return <div className="teamup-success-mark" aria-hidden="true"><Check size={38} /><i>✦</i><i>+</i><i>✧</i></div>;
}

export function ProjectCard({ project, children, owned = false, recommended = false }) {
    const projectPath = `${base}/${owned ? 'my-projects' : 'projects'}/${project.id}`;
    const open = project.roles.filter(role => role.remaining && project.status === 'OPEN');
    const skills = [...new Set(open.flatMap(role => [...role.requiredSkills, ...role.preferredSkills]))].slice(0, 5);
    return <article className={`teamup-panel teamup-card teamup-discover-card${recommended ? ' teamup-discover-recommended' : ''}`}>
        <div className="teamup-discover-info">
            <div className="teamup-card-top">
                <span className="teamup-discover-category"><span className="teamup-discover-icon"><CategoryIcon category={project.category} size={20} /></span>{categoryLabels[project.category]}</span>
                <ProjectStatus status={project.status} />
            </div>
            <h3><Link className="teamup-discover-link" to={projectPath}>{project.title}</Link></h3>
            <p className="teamup-excerpt">{project.description}</p>
            {!!open.length && <p className="teamup-card-roles"><strong>Looking for</strong> · {open.map(role => role.title).join(', ')}</p>}
            <Tags values={skills} />
            <div className="teamup-card-meta">
                <span><CalendarDays size={16} aria-hidden="true" /> {formatDate(project.deadline)}</span>
                <span><Users size={16} aria-hidden="true" /> {project.remaining} {project.remaining === 1 ? 'position' : 'positions'} left</span>
            </div>
            <Button className="village-view-project" nativeButton={false} render={<Link to={projectPath} />}
                aria-label={`View project: ${project.title}`}>View Project <span aria-hidden="true">→</span></Button>
        </div>
        {recommended && <div className="teamup-discover-match">
            <p><strong>Suggested role:</strong> {project.recommendation.role}</p>
            {project.recommendation.academicEligible === false && <p>Mandatory academic requirements are unmet.</p>}
            <MatchDetails score={project.score} factors={project.recommendation.factors} missing={project.recommendation.missingRequirements} compact />
        </div>}
        {children}
    </article>;
}

const labels = {
    required: 'Required skills', complementary: 'Skills that complement the team', academic: 'Relevant verified experience',
    interests: 'Shared interests', availability: 'Common availability', roles: 'Preferred role', skills: 'Skill compatibility',
};

export function MatchDetails({ score, factors, missing = [], compact = false }) {
    return <div className="teamup-match">
        {Number.isFinite(score) && <strong className="teamup-score">{score}% match</strong>}
        {compact && Number.isFinite(score) && <progress aria-label="Profile match" value={score} max={100} />}
        <details><summary>Why this matches</summary><ul>{Object.entries(factors).map(([key, factor]) => <li key={key}><strong>{labels[key]}:</strong>{' '}
            {factor.value === null ? (key === 'availability' ? 'Availability could not be verified' : 'Unknown or not specified')
                : key === 'availability' ? `${factor.minutes} verified shared minutes in the next 7 days${factor.unknownDays ? ` · ${factor.unknownDays} unverified days` : ''}`
                    : factor.matched?.length ? `${factor.matched.join(', ')}${key === 'roles' && factor.value === 0.5 ? ' (related role)' : ''}` : factor.value > 0 ? 'Matched' : 'No match'}</li>)}</ul>
        </details>
        {!!missing.length && <p><strong>Missing requirements:</strong> {missing.join(', ')}</p>}
    </div>;
}

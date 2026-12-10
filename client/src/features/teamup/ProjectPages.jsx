import { useEffect, useRef, useState } from 'react';
import { ArrowRight, CalendarDays, ChevronDown, Clock, Compass, FileText, Flag, FolderKanban, ListTodo, Plus, Search, Send, Sparkles, Users, X } from 'lucide-react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { InviteStudent } from './InviteStudent.jsx';
import { AvailabilityPage, MeetingsPage } from './TeamPages.jsx';
import { ProjectWork } from './ProjectWork.jsx';
import { TeamMembers } from './TeamMembers.jsx';
import { ProjectApplications } from './ProjectApplications.jsx';
import { ApplyForRole } from './ApplyForRole.jsx';
import { Button } from '../../components/ui/button.jsx';
import { ActionDialog } from '../../components/shared/ActionDialog.jsx';
import SearchableDropdown from '../../components/shared/SearchableDropdown.jsx';
import AdvisorDirectoryPagination from '../../components/advising/AdvisorDirectoryPagination.jsx';
import { CategoryIcon, Confirm, Empty, Formation, LinkButton, MatchDetails, Panel, ProjectCard, ProjectStatus, State, Tags } from './shared.jsx';
import VillageFacade from './VillageFacade.jsx';
import projectFrame from './interior-project-frame-alpha.webp';
import telescopeCat from './winter-telescope.jpg';
import { CategoryPicker } from './Inputs.jsx';
import { base, categoryLabels, formatDate, profileProgress, teamUp, useDebouncedValue, useTeamUp, errorMessage } from './resources.js';

function Recommendations({ recruitingCount }) {
    const [refresh, setRefresh] = useState(0);
    const profile = useTeamUp('/profile/me', refresh);
    const fields = profileProgress(profile.data ?? {});
    const canMatch = fields.some(field => field.label !== 'Project experience' && field.complete);
    const result = useTeamUp(profile.data && canMatch ? '/recommendations/projects' : null, refresh);
    const next = fields.filter(field => !field.complete).slice(0, 2).map(field => field.label.toLowerCase());
    return <section className="teamup-recommendations" aria-labelledby="teamup-recommended">
        <div className="teamup-section-head"><span className="village-eyebrow">The Gift Shop</span><h2 tabIndex={-1} id="teamup-recommended"><Sparkles size={19} aria-hidden="true" /> Picked for you</h2></div>
        <State result={profile.loading || profile.error ? profile : result} retry={() => setRefresh(refresh + 1)} label="Loading project recommendations" skeleton="recommended" />
        {!profile.loading && !profile.error && (!profile.data || !canMatch) && <div className="teamup-help-row teamup-recommend-empty"><img src={telescopeCat} alt="" />
            <div><h3>Your next adventure is waiting.</h3>
                <p>{profile.data ? `Add ${next.join(' or ')} so we can match you with relevant projects.`
                    : 'Tell us what you enjoy and what you can contribute. We’ll use that to surface relevant roles.'}</p></div>
            <LinkButton to={`${base}/profile`}>{profile.data ? 'Complete profile' : 'Build my profile'} <ArrowRight aria-hidden="true" /></LinkButton>
        </div>}
        {result.data?.length === 0 && <div className="teamup-help-row teamup-recommend-empty"><img src={telescopeCat} alt="" />
            <div><h3>Your next adventure is waiting.</h3><p>{recruitingCount === 0 ? 'There are no recruiting projects right now.' : 'We haven’t found a matching project just yet. Keep your skills and interests up to date to discover more opportunities.'}</p></div>
            <LinkButton to={`${base}/profile`}>Update my profile</LinkButton>
        </div>}
        {!!result.data?.length && <div className="teamup-discover-recommendations">{result.data.map(project =>
            <ProjectCard key={project.id} project={project} recommended />)}</div>}
    </section>;
}

function ManagedCard({ project, refresh }) {
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    async function close() {
        setSaving(true);
        setMessage('');
        try {
            await teamUp(`/projects/${project.id}/close`, { method: 'post' });
            toast.success('Recruitment closed.');
            refresh();
        } catch (error) { setMessage(errorMessage(error)); }
        finally { setSaving(false); }
    }
    const link = `${base}/projects/${project.id}`;
    const vacant = project.status === 'OPEN' ? project.roles.filter(role => role.remaining) : [];
    return <article className="teamup-owned-row">
        <div className="teamup-owned-icon"><CategoryIcon category={project.category} size={28} /></div>
        <div className="teamup-owned-info">
            <div className="teamup-card-top"><span className="teamup-owned-category">{categoryLabels[project.category]}</span><ProjectStatus status={project.status} /></div>
            <h3><Link className="teamup-owned-link" to={`${base}/my-projects/${project.id}`}>{project.title}</Link></h3>
            {!!vacant.length && <p><strong>Looking for</strong> · {vacant.map(role => role.title).join(', ')}</p>}
            <Tags values={[...new Set(project.roles.flatMap(role => [...role.requiredSkills, ...role.preferredSkills]))]} />
            <p className="teamup-inline"><CalendarDays size={16} aria-hidden="true" />Recruitment deadline · {formatDate(project.deadline)}</p>
        </div>
        <div className="teamup-owned-management">
        <Formation accepted={project.maxTeamSize - project.remaining} maximum={project.maxTeamSize} initials={project.memberInitials} />
        <div className="teamup-actions">
            {vacant.length > 0 &&
                <LinkButton to={`${base}/my-projects/${project.id}?tab=recruitment&section=recommendations`} variant="default">Find teammates</LinkButton>}
            <LinkButton to={`${link}/edit`}>Edit project</LinkButton>
            {project.status !== 'CLOSED' && <>
                <Button variant="outline" disabled={saving} onClick={() => { setMessage(''); setConfirmOpen(true); }}>Close recruitment</Button>
                <Confirm button="Close recruitment" title="Close recruitment?"
                    description="Existing members and recruitment history will be preserved." onConfirm={close} busy={saving}
                    open={confirmOpen} onOpenChange={setConfirmOpen} />
            </>}
        </div>
        {message && <p role="alert" className="teamup-error">{message}</p>}
        </div>
    </article>;
}

export function ProjectsPage({ owned = false }) {
    const [draft, setDraft] = useState('');
    const [category, setCategory] = useState('');
    const [recruitment, setRecruitment] = useState('');
    const [page, setPage] = useState(1);
    const [refresh, setRefresh] = useState(0);
    const [suggest, setSuggest] = useState(false);
    const search = useDebouncedValue(draft.trim());
    const params = new URLSearchParams({ scope: owned ? 'owned' : 'open', search, page });
    if (recruitment) params.set('recruitment', recruitment);
    if (category) params.set('category', category);
    const result = useTeamUp(`/projects?${params}`, refresh);
    const unfiltered = useTeamUp(!owned && (search || category) ? '/projects?scope=open' : null, refresh);
    const recruitingCount = search || category ? unfiltered.data?.total : result.data?.total;
    const projects = result.data?.projects ?? [];
    const suggestions = [...new Set(projects.flatMap(project => [
        project.title, ...project.roles.filter(role => role.remaining).flatMap(role => [role.title, ...role.requiredSkills, ...role.preferredSkills]),
    ]))].filter(text => text.toLowerCase().includes(search.toLowerCase()) && text.toLowerCase() !== draft.trim().toLowerCase()).slice(0, 5);
    function updateSearch(next) {
        setDraft(next);
        setPage(1);
    }
    return <div className="teamup-stack">
        <section className={`teamup-panel teamup-discovery ${owned ? 'village-workshop' : 'village-market'}`} aria-labelledby="teamup-results">
            <VillageFacade room={owned ? 'workshop' : 'market'} />
            <div className="teamup-section-head">
                <div className="village-room-sign"><span className="village-eyebrow">{owned ? 'The Christmas Workshop' : 'The Christmas Market'}</span><h2 tabIndex={-1} id="teamup-results">{owned ? 'My Projects' : 'Explore Projects'}</h2>
                    {owned && <p>Manage your ideas and watch your teams grow.</p>}</div>
            </div>
            {owned && <div className="teamup-filters" role="group" aria-label="Recruitment status">
                {[['', 'All projects'], ['recruiting', 'Recruiting'], ['closed', 'Closed']].map(([value, label]) =>
                    <Button key={value} variant={recruitment === value ? 'default' : 'outline'} size="sm"
                        aria-pressed={recruitment === value} onClick={() => { setRecruitment(value); setPage(1); }}>{label}</Button>)}
            </div>}
            <div className="teamup-search" role="search">
                <div className="teamup-search-control" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setSuggest(false); }}>
                    <Search size={18} aria-hidden="true" />
                    <input type="search" aria-label="Search projects" value={draft} maxLength={120}
                        placeholder="Search by project, role or skill" onFocus={() => setSuggest(true)}
                        onChange={event => { updateSearch(event.target.value); setSuggest(true); }}
                        onKeyDown={event => { if (event.key === 'Escape') setSuggest(false); }} />
                    {!!draft && <Button type="button" size="icon" variant="ghost" aria-label="Clear project search" onClick={() => { updateSearch(''); setSuggest(false); }}><X aria-hidden="true" /></Button>}
                    {!owned && suggest && search === draft.trim() && !!suggestions.length && <div className="teamup-search-suggestions">
                        <p>From open projects</p>
                        {suggestions.map(value => <button type="button" key={value} onClick={() => { updateSearch(value); setSuggest(false); }}>{value}</button>)}
                    </div>}
                </div>
                <CategoryPicker value={category} allLabel="All categories" onChange={value => { setCategory(value); setPage(1); }} />
                <LinkButton to={`${base}/projects/new`} variant="default"><Plus aria-hidden="true" /> Create project</LinkButton>
            </div>
            {!!category && <div className="teamup-active-filter">
                <Button type="button" variant="outline" size="sm" aria-label={`Remove category filter: ${categoryLabels[category]}`}
                    onClick={() => { setCategory(''); setPage(1); }}>{categoryLabels[category]} <X aria-hidden="true" /></Button>
            </div>}
            <div className="teamup-discovery-content">
                <div className="teamup-results">
            <State result={result} retry={() => setRefresh(refresh + 1)} label="Loading project announcements" skeleton={owned ? "owned" : "discover"} />
            {result.data?.projects.length === 0 && <div className="teamup-empty teamup-inline-empty">
                <span className="teamup-empty-icon">{owned ? <FolderKanban aria-hidden="true" /> : <Compass aria-hidden="true" />}</span>
                <h3>{recruitment ? 'No projects in this filter' : search || category ? 'No projects match your search' : owned ? 'Your first project starts here' : 'No open projects right now'}</h3>
                <p>{recruitment ? 'Try a different recruitment filter.' : search || category ? 'Try a different title, role, skill, or category.'
                    : owned ? 'Publish an announcement to tell students about your idea and the teammates you need.'
                    : 'Have an idea? Create a project and give other students a chance to find it. Example searches when projects are available: React, design, robotics.'}</p>
                {recruitment ? <Button variant="outline" onClick={() => { setRecruitment(''); setPage(1); }}>All projects</Button> : search || category ? <Button variant="outline" onClick={() => { updateSearch(''); setCategory(''); }}>Reset search and category</Button>
                    : <LinkButton to={`${base}/projects/new`} variant={owned ? 'default' : 'outline'}>Create a project</LinkButton>}
            </div>}
            {!!projects.length && <>
                <div className={owned ? "teamup-owned-list" : "teamup-grid"}>{projects.map(project => owned ? <ManagedCard key={project.id} project={project} refresh={() => {
                    if (recruitment === 'recruiting' && projects.length === 1 && page > 1) setPage(page - 1);
                    setRefresh(value => value + 1);
                }} />
                    : <ProjectCard key={project.id} project={project} />)}</div>
            </>}
            {result.data?.total > result.data?.pageSize && <AdvisorDirectoryPagination page={result.data.page} pageSize={result.data.pageSize} total={result.data.total}
                itemLabel="projects" ariaLabel="Project results pages" onPageChange={setPage} />}
            {page > 1 && result.data && !projects.length && <Button variant="outline" onClick={() => setPage(1)}>Return to first page</Button>}
                </div>
                {!owned && <Recommendations recruitingCount={recruitingCount} />}
            </div>
        </section>
    </div>;
}

const projectSections = {
    recruitment: [['applications', 'Applications', FileText], ['recommendations', 'Recommended teammates', Users], ['invitations', 'Sent invitations', Send]],
    team: [['members', 'Members', Users], ['meetings', 'Meetings', CalendarDays], ['availability', 'Common availability', Clock]],
    work: [['teamup-project-tasks', 'Tasks', ListTodo], ['teamup-project-milestones', 'Milestones', Flag]],
};

function ProjectNavigation({ tabs, tab, section, hash, href, returnState, pendingCount, locationKey }) {
    const [menu, setMenu] = useState(null);
    const open = menu?.locationKey === locationKey ? menu.id : null;
    const nav = useRef(null);

    useEffect(() => {
        if (!open) return;
        const dismiss = event => {
            if (!nav.current?.contains(event.target)) setMenu(null);
        };
        document.addEventListener('pointerdown', dismiss);
        return () => document.removeEventListener('pointerdown', dismiss);
    }, [open]);

    return <nav ref={nav} className="teamup-project-tabs" aria-label="Project workspace"
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setMenu(null); }}
        onKeyDown={event => {
            if (event.key !== 'Escape' || !open) return;
            event.preventDefault();
            event.stopPropagation();
            nav.current.querySelector('[aria-expanded="true"]')?.focus();
            setMenu(null);
        }}>
        {tabs.map(([id, label]) => id === 'overview'
            ? <Link key={id} to={href(id)} state={returnState} aria-current={tab === id ? 'page' : undefined}
                onClick={() => setMenu(null)}>{label}</Link>
            : <div className="teamup-project-menu" key={id}>
                <button type="button" className="teamup-project-menu-trigger" aria-expanded={open === id}
                    aria-controls={`teamup-project-menu-${id}`} aria-current={tab === id ? 'page' : undefined}
                    onClick={() => setMenu(open === id ? null : { id, locationKey })}>
                    {label}<ChevronDown size={14} aria-hidden="true" />
                </button>
                <div className="teamup-project-menu-options" id={`teamup-project-menu-${id}`} hidden={open !== id} inert={open !== id}>
                    {projectSections[id].map(([value, text, Icon]) => {
                        const selected = tab === id && (id === 'work' ? (hash.slice(1) || 'teamup-project-tasks') === value : section === value);
                        return <Link key={value} to={id === 'work' ? `${href(id)}#${value}` : href(id, value)}
                            state={returnState} aria-current={selected ? 'location' : undefined}
                            onClick={event => {
                                event.currentTarget.closest('.teamup-project-menu').querySelector('button').focus({ preventScroll: true });
                                setMenu(null);
                            }}>
                            <Icon size={16} aria-hidden="true" />{text}
                            {value === 'applications' && pendingCount > 0 && <span className="teamup-tab-count">{pendingCount}</span>}
                        </Link>;
                    })}
                </div>
            </div>)}
    </nav>;
}

export function ProjectDetails() {
    const { projectId } = useParams();
    const [searchParams] = useSearchParams();
    const { state, pathname, hash, key } = useLocation();
    const [refresh, setRefresh] = useState(0);
    const result = useTeamUp(`/projects/${projectId}`, refresh);
    const [message, setMessage] = useState('');
    const [saving, setSaving] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const applications = useTeamUp(result.data?.isOwner ? `/projects/${projectId}/applications` : null, refresh);
    const pendingCount = applications.data?.filter(item => item.status === "PENDING").length;
    if (!result.data) return <State result={result} retry={() => setRefresh(refresh + 1)} label="Loading project details" skeleton="details" tab={searchParams.get('tab')} section={searchParams.get('section')} workspace={pathname.includes('/my-projects/') || pathname.includes('/my-teams/') || Boolean(searchParams.get('tab'))} />;
    const project = result.data;
    const member = project.isOwner || project.isMember;
    const tabs = [['overview', 'Overview'], ...(project.isOwner ? [['recruitment', 'Recruitment']] : []),
        ...(member ? [['team', 'Team'], ['work', 'Tasks & milestones']] : [])];
    const requested = searchParams.get('tab');
    const legacy = { applications: 'recruitment', members: 'team' };
    const tab = tabs.some(([id]) => id === (legacy[requested] ?? requested)) ? (legacy[requested] ?? requested) : 'overview';
    const sections = tab === 'work' ? [] : projectSections[tab] ?? [];
    const section = sections.some(([id]) => id === searchParams.get('section')) ? searchParams.get('section') : sections[0]?.[0];
    const href = (next, subsection) => `?tab=${next}${subsection ? `&section=${subsection}` : ''}`;
    const fromTeams = pathname.startsWith(`${base}/my-teams/`) || state?.fromTeams;
    const returnState = { ...state, fromTeams: Boolean(fromTeams), fromOwned: project.isOwner && !fromTeams };
    async function close() {
        setSaving(true);
        setMessage('');
        try {
            await teamUp(`/projects/${projectId}/close`, { method: 'post' });
            toast.success('Recruitment closed.');
            setConfirmOpen(false);
            setRefresh(refresh + 1);
        } catch (error) {
            setMessage(errorMessage(error));
        } finally {
            setSaving(false);
        }
    }
    return <div className="village-project-room">
        <div className="village-project-frame" aria-hidden="true" style={{ borderImageSource: `url(${JSON.stringify(projectFrame)})` }} />
        <article className={`teamup-panel teamup-announcement teamup-project-details${member ? " teamup-project-workspace" : ""}`}>
        <header className="teamup-announcement-head">
            <div className="teamup-detail-identity">
                <div className="teamup-detail-icon"><CategoryIcon category={project.category} size={28} /></div>
                <div className="teamup-detail-identity-content">
                    <h2>{project.title}</h2>
                    <span className="teamup-detail-category">{categoryLabels[project.category]}{member && (project.isOwner ? " · Project owner" : " · Team member")}</span>
                    {project.isOwner && <div className="teamup-project-header-actions">
                        <LinkButton to={`${base}/projects/${project.id}/edit`} state={returnState}>Edit project</LinkButton>
                        {project.status !== "CLOSED" && <>
                            <Button variant="outline" disabled={saving} onClick={() => { setMessage(''); setConfirmOpen(true); }}>Close recruitment</Button>
                            {confirmOpen && <ActionDialog open busy={saving} onClose={() => !saving && setConfirmOpen(false)}
                                title="Close recruitment?" description="Existing members and recruitment history will be preserved."
                                footer={<><Button variant="outline" className="action-dialog-cancel" disabled={saving} onClick={() => setConfirmOpen(false)}>Keep current</Button>
                                    <Button className="action-dialog-submit" disabled={saving} onClick={close}>{saving ? 'Closing…' : 'Close recruitment'}</Button></>}>
                                {message && <p className="teamup-error" role="alert">{message}</p>}
                            </ActionDialog>}
                        </>}
                    </div>}
                </div>
            </div>
            <div className="teamup-announcement-facts">
                <div className="teamup-detail-recruitment"><ProjectStatus status={project.status} /></div>
                <span><CalendarDays size={16} aria-hidden="true" /> <span><strong>Recruitment deadline</strong><br />{formatDate(project.deadline)} · Cairo</span></span>
                <div className="teamup-detail-formation"><Formation accepted={project.maxTeamSize - project.remaining} maximum={project.maxTeamSize} /></div>
            </div>
        </header>
        {member && <ProjectNavigation locationKey={key} tabs={tabs} tab={tab} section={section} hash={hash}
            href={href} returnState={returnState} pendingCount={pendingCount} />}
        {message && !confirmOpen && <p className="teamup-error teamup-workspace-message" role="alert">{message}</p>}
        <div className="teamup-announcement-body">
            {tab === 'work' ? <ProjectWork key={project.id} project={project} anchor={hash.slice(1)} />
                : tab === 'team' ? (section === 'meetings' ? <MeetingsPage teamId={project.id} embedded />
                    : section === 'availability' ? <AvailabilityPage teamId={project.id} embedded />
                    : <TeamMembers project={project} onChanged={() => setRefresh(value => value + 1)} />)
                : tab === 'recruitment' ? (section === 'recommendations' ? <TeammatesPage projectId={project.id} embedded />
                    : section === 'invitations' ? <SentInvitations project={project} />
                    : <ProjectApplications project={project} onDecision={() => setRefresh(value => value + 1)} />)
                : <>
            <section><h3>About the project</h3><p className="teamup-description">{project.description}</p>
                {!!project.interests?.length && <div className="teamup-detail-interests"><h4>Project interests</h4><Tags values={project.interests} /></div>}
            </section>
            <section><h3>Academic requirements</h3>
                <dl className="teamup-definition teamup-detail-criteria">
                    <div><dt>Eligible majors</dt><dd>{project.criteria.majors.length ? <Tags values={project.criteria.majors.map(major => ({ CS: 'Computer Science (CS)', DMET: 'Digital Media Engineering and Technology (DMET)' }[major] ?? major))} /> : 'All majors'}</dd></div>
                    <div><dt>Minimum semester</dt><dd>{project.criteria.minimumSemester == null ? 'Any semester' : `Semester ${project.criteria.minimumSemester}`}</dd></div>
                    <div><dt>Completed courses</dt><dd>{project.criteria.completedCourses.length ? <Tags values={project.criteria.completedCourses} /> : 'None specified'}</dd></div>
                </dl>
            </section>
            <section><h3>Project roles</h3>
                {!project.roles.length && <p>No roles have been listed.</p>}
                <div className="teamup-role-list">{project.roles.map(role => <div className="teamup-review-role" key={role.id}>
                    <div className="teamup-detail-role-header">
                        <h4>{role.title}</h4>
                        <div className="teamup-detail-role-actions">
                            <span>{project.status === 'OPEN' ? role.remaining : 0} of {role.openings} seats available</span>
                            {!project.isOwner && !project.isMember && (project.pendingApplicationRoleIds?.includes(role.id)
                                ? <p role="status">Application pending</p>
                                : project.status === 'OPEN' && role.remaining > 0 && <ApplyForRole project={project} role={role}
                                    onApplied={() => setRefresh(value => value + 1)} />)}
                        </div>
                    </div>
                    <div className="teamup-fields teamup-detail-skills"><div><strong>Required skills</strong>{role.requiredSkills.length ? <Tags values={role.requiredSkills} /> : <p>None specified.</p>}</div>
                        <div><strong>Preferred skills</strong>{role.preferredSkills.length ? <Tags values={role.preferredSkills} /> : <p>None specified.</p>}</div></div>
                </div>)}</div>
            </section>
            </>}
        </div>
    </article>
    </div>;
}

export function TeammatesPage({ projectId: suppliedId, embedded = false } = {}) {
    const { projectId: routeId } = useParams();
    const projectId = suppliedId ?? routeId;
    const [role, setRole] = useState('');
    const [refresh, setRefresh] = useState(0);
    const project = useTeamUp(`/projects/${projectId}`, refresh);
    const available = project.data?.isOwner && project.data.status === 'OPEN' ? project.data.roles.filter(item => item.remaining) : [];
    const selectedRole = available.find(item => item.id === role) ?? available[0];
    const result = useTeamUp(selectedRole ? `/projects/${projectId}/recommendations/teammates?roleId=${selectedRole.id}` : null, refresh);
    if (!project.data) return <State result={project} retry={() => setRefresh(refresh + 1)} label="Loading project roles" skeleton="roles" />;
    return <div className="teamup-stack">
        <Panel className="teamup-recruitment-heading teamup-candidate-heading">
            <div><h2>Recommended teammates</h2><p>{!embedded && <><strong>{project.data.title}</strong> · </>}Compare eligible, discoverable students by role and review their match breakdown.</p>
                {!selectedRole && <p>Recommendations are available to the project owner for vacant roles during open recruitment.</p>}
            </div>
            {selectedRole && <div className="teamup-field">
                <label htmlFor="teamup-vacant-role">Vacant role</label>
                <SearchableDropdown id="teamup-vacant-role" value={selectedRole.id}
                    options={available.map(item => ({ value: item.id, label: item.title }))}
                    onChange={setRole} placeholder="Choose a vacant role" allowEmpty={false} />
            </div>}
        </Panel>
        <State result={result} retry={() => setRefresh(refresh + 1)} label="Loading teammate recommendations" skeleton="candidate" />
        {result.data?.length === 0 && <Empty title="No matching teammates found"><p>Recommendations require a positive match and an active, discoverable student who meets the academic requirements.</p></Empty>}
        {!!result.data?.length && <div className="teamup-candidate-list">{result.data.map(candidate => <Panel key={candidate.id} className="teamup-candidate-card">
            <div className="teamup-candidate-top">
                <div className="teamup-candidate-avatar" aria-hidden="true">{candidate.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()}</div>
                <div className="teamup-candidate-identity"><h3>{candidate.name}</h3><p>{candidate.recruiting ? 'Available to join projects' : 'Recruitment availability not indicated'}</p></div>
                {Number.isFinite(candidate.score) && <div className="teamup-candidate-score"><strong>{candidate.score}%</strong><span>Match score</span></div>}
            </div>
            <div className="teamup-candidate-info">
                <Tags values={candidate.skills} />
                {!!candidate.preferredRoles.length && <p><strong>Preferred roles:</strong> {candidate.preferredRoles.join(', ')}</p>}
                {candidate.experience && <p className="teamup-description"><strong>Self-reported experience:</strong> {candidate.experience}</p>}
            </div>
            <div className="teamup-candidate-footer">
                <MatchDetails factors={candidate.factors} missing={candidate.factors.required.missing} />
                <div className="teamup-candidate-action"><InviteStudent key={`${candidate.id}-${selectedRole.id}`} project={project.data} role={selectedRole}
                    candidate={candidate} onInvited={() => setRefresh(value => value + 1)} /></div>
            </div>
        </Panel>)}</div>}
    </div>;
}

function SentInvitations({ project }) {
    const [refresh, setRefresh] = useState(0);
    const result = useTeamUp(`/projects/${project.id}/invitations`, refresh);
    return <section>
        <div className="teamup-section-head"><h3>Sent invitations</h3>
            {result.data && <span>{result.data.filter(item => item.status === 'PENDING').length} pending</span>}</div>
        <p>Invitations do not reserve seats until accepted and validated.</p>
        {!result.data ? <State result={result} retry={() => setRefresh(value => value + 1)} label="Loading sent invitations" skeleton="invitations" />
            : !result.data.length ? <p>No invitations sent yet.</p>
            : <div className="teamup-work-table"><table><thead><tr><th>Student</th><th>Role</th><th>Sent</th><th>Status</th></tr></thead>
                <tbody>{result.data.map(item => <tr key={item.id}><td>{item.name}{item.message && <details><summary>Invitation message</summary><p className="teamup-description">{item.message}</p></details>}</td><td>{item.roleTitle}</td><td>{formatDate(item.createdAt)}</td><td><span className="teamup-status" data-status={item.status === "ACCEPTED" ? "CONFIRMED" : item.status}>{item.status === 'PENDING' ? 'Pending' : item.status === 'ACCEPTED' ? 'Accepted' : item.status === 'SUPERSEDED' ? 'Already joined' : 'Declined'}</span></td></tr>)}</tbody></table></div>}
    </section>;
}

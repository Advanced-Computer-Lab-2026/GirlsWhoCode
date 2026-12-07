import { useState } from 'react';
import { ArrowRight, CalendarDays, Compass, FolderKanban, MoreHorizontal, Plus, Search, Sparkles, X } from 'lucide-react';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { InviteStudent } from './InviteStudent.jsx';
import { ProjectWork } from './ProjectWork.jsx';
import { TeamMembers } from './TeamMembers.jsx';
import { ProjectApplications } from './ProjectApplications.jsx';
import { ApplyForRole } from './ApplyForRole.jsx';
import { Button } from '../../components/ui/button.jsx';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '../../components/ui/dropdown-menu.jsx';
import SearchableDropdown from '../../components/shared/SearchableDropdown.jsx';
import AdvisorDirectoryPagination from '../../components/advising/AdvisorDirectoryPagination.jsx';
import { CategoryArt, CategoryIcon, Confirm, Empty, Formation, LinkButton, MatchDetails, Panel, ProjectCard, ProjectStatus, State, Tags } from './shared.jsx';
import teamwork from './winter-library.jpg';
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
        <div className="teamup-section-head"><h2 id="teamup-recommended"><Sparkles size={19} aria-hidden="true" /> Picked for you</h2></div>
        <State result={profile.loading || profile.error ? profile : result} retry={() => setRefresh(refresh + 1)} label="Loading project recommendations" />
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
        <CategoryArt category={project.category} />
        <div className="teamup-owned-info">
            <div className="teamup-card-top"><span className="teamup-category">{categoryLabels[project.category]}</span><ProjectStatus status={project.status} /></div>
            <h3>{project.title}</h3>
            {!!vacant.length && <p><strong>Looking for</strong> · {vacant.map(role => role.title).join(', ')}</p>}
            <Tags values={[...new Set(project.roles.flatMap(role => [...role.requiredSkills, ...role.preferredSkills]))]} />
            <p className="teamup-inline"><CalendarDays size={16} aria-hidden="true" />Recruitment deadline · {formatDate(project.deadline)}</p>
        </div>
        <div className="teamup-owned-management">
        <Formation accepted={project.maxTeamSize - project.remaining} maximum={project.maxTeamSize} initials={project.memberInitials} />
        <div className="teamup-actions">
            {vacant.length > 0 &&
                <LinkButton to={`${link}/recommendations`} variant="default">Find teammates</LinkButton>}
            <LinkButton to={`${link}/edit`}>Edit project</LinkButton>
            <LinkButton to={`${base}/my-projects/${project.id}`}>View project</LinkButton>
            {project.status !== 'CLOSED' && <>
                <DropdownMenu>
                    <DropdownMenuTrigger render={<Button variant="outline" size="icon" />} aria-label="More project actions" disabled={saving}>
                        <MoreHorizontal size={18} aria-hidden="true" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-auto min-w-44">
                        <DropdownMenuItem disabled={saving} onClick={() => setConfirmOpen(true)}>
                            Close recruitment
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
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
        {!owned && <section className="teamup-intro">
            <div className="teamup-intro-copy">
                <span className="teamup-eyebrow">✦ SOMETHING WONDERFUL STARTS HERE</span>
                <h2>Great ideas start<br /><em>with great teams.</em></h2>
                <p>Find your people, bring your ideas to life, and create a little magic together.</p>
                <LinkButton to={`${base}/projects/new`} variant="default"><Plus aria-hidden="true" /> Create project</LinkButton>
            </div>
            <img className="teamup-intro-art" src={teamwork} alt="University students sharing ideas in a warmly lit library beside a snowy arched window" />
        </section>}
        <section className="teamup-panel teamup-discovery" aria-labelledby="teamup-results">
            <div className="teamup-section-head">
                <div><h2 id="teamup-results">{owned ? 'My project workspace' : 'Explore Projects'}</h2>
                    {owned && <p>Manage your ideas and watch your teams grow.</p>}</div>
                {owned && <LinkButton to={`${base}/projects/new`} variant="default"><Plus aria-hidden="true" /> Create project</LinkButton>}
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
            </div>
            {!!category && <div className="teamup-active-filter">
                <Button type="button" variant="outline" size="sm" aria-label={`Remove category filter: ${categoryLabels[category]}`}
                    onClick={() => { setCategory(''); setPage(1); }}>{categoryLabels[category]} <X aria-hidden="true" /></Button>
            </div>}
            <div className="teamup-discovery-content">
                <div className="teamup-results">
            <State result={result} retry={() => setRefresh(refresh + 1)} label="Loading project announcements" />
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

export function ProjectDetails() {
    const { projectId } = useParams();
    const [searchParams] = useSearchParams();
    const { state } = useLocation();
    const [refresh, setRefresh] = useState(0);
    const result = useTeamUp(`/projects/${projectId}`, refresh);
    const [message, setMessage] = useState('');
    const [saving, setSaving] = useState(false);
    if (!result.data) return <State result={result} retry={() => setRefresh(refresh + 1)} label="Loading project details" />;
    const project = result.data;
    const showWork = project.isMember && searchParams.get('tab') === 'work';
    const showMembers = project.isMember && searchParams.get('tab') === 'members';
    const showApplications = project.isOwner && searchParams.get('tab') === 'applications';
    async function close() {
        setSaving(true);
        setMessage('');
        try {
            await teamUp(`/projects/${projectId}/close`, { method: 'post' });
            toast.success('Recruitment closed.');
            setRefresh(refresh + 1);
        } catch (error) {
            setMessage(errorMessage(error));
        } finally {
            setSaving(false);
        }
    }
    return <article className="teamup-panel teamup-announcement teamup-project-details">
        <header className="teamup-announcement-head">
            <div className="teamup-detail-identity">
                <div className="teamup-detail-icon"><CategoryIcon category={project.category} size={28} /></div>
                <div className="teamup-detail-identity-content">
                    <h2>{project.title}</h2>
                    <span className="teamup-detail-category">{categoryLabels[project.category]}</span>
                </div>
            </div>
            <div className="teamup-announcement-facts">
                <div className="teamup-detail-recruitment"><ProjectStatus status={project.status} /></div>
                <span><CalendarDays size={16} aria-hidden="true" /> <span><strong>Recruitment deadline</strong><br />{formatDate(project.deadline)} · Cairo</span></span>
                <div className="teamup-detail-formation"><Formation accepted={project.maxTeamSize - project.remaining} maximum={project.maxTeamSize} /><span>{project.remaining} of {project.maxTeamSize} seats left</span></div>
            </div>
        </header>
        {(project.isOwner || project.isMember) && <div className="teamup-announcement-actions">
            <div className="teamup-actions">
                {project.isOwner && <LinkButton to={`${base}/projects/${project.id}/edit`}>Edit project</LinkButton>}
                {project.isOwner && project.status !== 'CLOSED' && <Confirm title="Close recruitment?" button="Close recruitment"
                    description="Existing members and recruitment history will be preserved." onConfirm={close} busy={saving} />}
                {project.isOwner && project.status === 'OPEN' && project.roles.some(role => role.remaining) &&
                    <LinkButton to={`${base}/projects/${project.id}/recommendations`}>Recommended teammates</LinkButton>}
                {project.isMember && <LinkButton to={`${base}/teams/${project.id}/availability`}>Team availability</LinkButton>}
                {project.isMember && <LinkButton to={showMembers ? "?tab=overview" : "?tab=members"}
                    state={state} variant={showMembers ? "default" : "outline"}>{showMembers ? "Back to project" : "Team members"}</LinkButton>}
                {project.isMember && <LinkButton to={showWork ? "?tab=overview" : "?tab=work"}
                    state={state} variant={showWork ? "default" : "outline"}>{showWork ? "Back to project" : "Tasks & milestones"}</LinkButton>}
                {project.isOwner && <LinkButton to={showApplications ? "?tab=overview" : "?tab=applications"}
                    state={state} variant={showApplications ? "default" : "outline"}>{showApplications ? "Back to project" : "Project applications"}</LinkButton>}
            </div>
            {message && <p className="teamup-error" role="alert">{message}</p>}
        </div>}
        <div className="teamup-announcement-body">
            {showWork ? <ProjectWork key={project.id} project={project} /> : showMembers ? <TeamMembers project={project} onChanged={() => setRefresh(value => value + 1)} /> : showApplications ? <ProjectApplications project={project} onDecision={() => setRefresh(value => value + 1)} /> : <>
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
    </article>;
}

export function TeammatesPage() {
    const { projectId } = useParams();
    const [role, setRole] = useState('');
    const [refresh, setRefresh] = useState(0);
    const project = useTeamUp(`/projects/${projectId}`, refresh);
    const available = project.data?.isOwner && project.data.status === 'OPEN' ? project.data.roles.filter(item => item.remaining) : [];
    const selectedRole = available.find(item => item.id === role) ?? available[0];
    const result = useTeamUp(selectedRole ? `/projects/${projectId}/recommendations/teammates?roleId=${selectedRole.id}` : null, refresh);
    if (!project.data) return <State result={project} retry={() => setRefresh(refresh + 1)} label="Loading project roles" />;
    return <div className="teamup-stack">
        <Panel className="teamup-recruitment-heading"><h2>Recommended teammates</h2><p><strong>{project.data.title}</strong> · Choose a vacant role to compare eligible, discoverable students. Open a match explanation to see how the score was calculated.</p>
            {selectedRole ? <div className="teamup-field">
                <label htmlFor="teamup-vacant-role">Vacant role</label>
                <SearchableDropdown id="teamup-vacant-role" value={selectedRole.id}
                    options={available.map(item => ({ value: item.id, label: item.title }))}
                    onChange={setRole} placeholder="Choose a vacant role" allowEmpty={false} />
            </div>
                : <p>Recommendations are available to the project owner for vacant roles during open recruitment.</p>}
        </Panel>
        <State result={result} retry={() => setRefresh(refresh + 1)} label="Loading teammate recommendations" />
        {result.data?.length === 0 && <Empty title="No eligible teammates found"><p>Only active, discoverable students who meet the project’s academic requirements appear here.</p></Empty>}
        {!!result.data?.length && <div className="teamup-grid">{result.data.map(candidate => <Panel key={candidate.id}>
            <h3>{candidate.name}</h3><p>{candidate.recruiting ? 'Available to join projects' : 'Recruitment availability not indicated'}</p>
            <Tags values={candidate.skills} />
            {!!candidate.preferredRoles.length && <p><strong>Preferred roles:</strong> {candidate.preferredRoles.join(', ')}</p>}
            {candidate.experience && <p className="teamup-description"><strong>Self-reported experience:</strong> {candidate.experience}</p>}
            <MatchDetails score={candidate.score} factors={candidate.factors} missing={candidate.factors.required.missing} />
            <InviteStudent key={`${candidate.id}-${selectedRole.id}`} project={project.data} role={selectedRole}
                candidate={candidate} onInvited={() => setRefresh(value => value + 1)} />
        </Panel>)}</div>}
    </div>;
}

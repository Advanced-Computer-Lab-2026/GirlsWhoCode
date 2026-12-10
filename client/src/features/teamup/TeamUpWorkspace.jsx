import { House } from 'lucide-react';
import villagePlaque from './interior-village-plaque.webp';
import { Link, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useLayoutEffect } from 'react';
import { Breadcrumbs } from '../../components/Breadcrumbs.jsx';
import ProjectWizard from './ProjectWizard.jsx';
import ProfilePage from './ProfilePage.jsx';
import { ProjectDetails, ProjectsPage } from './ProjectPages.jsx';
import { MyTeamsPage } from './TeamPages.jsx';
import { Empty, LinkButton } from './shared.jsx';
import { base, discoverPath } from './resources.js';
import './teamup.css';
import './discover.css';
import './project-details.css';
import './project-workspace.css';
import './village.css';
import './village-interiors.css';
import './village-refinements.css';
import WinterVillage from './WinterVillage.jsx';

function LegacyProjectRoute({ section, recruitment = false }) {
    const { projectId, teamId } = useParams();
    const { search, state } = useLocation();
    const query = new URLSearchParams(search);
    query.set('tab', recruitment ? 'recruitment' : 'team');
    query.set('section', section);
    return <Navigate replace to={`${base}/${recruitment ? 'my-projects' : state?.fromOwned ? 'my-projects' : 'my-teams'}/${projectId ?? teamId}?${query}`}
        state={recruitment ? { ...state, fromOwned: true } : { ...state, fromTeams: state?.fromTeams ?? !state?.fromOwned }} />;
}

export default function TeamUpWorkspace() {
    const { pathname, hash, key, state } = useLocation();
    const route = pathname.slice(base.length);
    const project = route.match(/^\/projects\/([^/]+)\/(edit|recommendations)$/);
    const team = route.match(/^\/teams\/[^/]+\/(availability|meetings)$/);
    const ownedDetail = route.startsWith('/my-projects/') || state?.fromOwned;
    const teamDetail = route.startsWith('/my-teams/');
    const projectDetails = ownedDetail || teamDetail || route.startsWith('/projects/');
    const parentTab = (teamDetail || state?.fromTeams) ? '/my-teams' : ownedDetail ? '/my-projects' : '/discover';
    const parentLabel = (teamDetail || state?.fromTeams) ? 'My Teams' : ownedDetail ? 'My Projects' : 'Discover';
    const trail = project ? [{ label: state?.fromTeams ? 'My Teams' : 'My Projects', to: `${base}/${state?.fromTeams ? 'my-teams' : 'my-projects'}` }, { label: 'Project workspace', to: `${base}/${state?.fromTeams ? 'my-teams' : 'my-projects'}/${project[1]}` },
        { label: project[2] === 'edit' ? 'Edit project' : 'Recommended teammates' }]
        : team ? [{ label: 'My Teams', to: `${base}/my-teams` }, { label: team[1] === 'meetings' ? 'Meetings' : 'Common availability' }]
        : route === '/projects/new' ? [{ label: 'My Projects', to: `${base}/my-projects` }, { label: 'Create project' }]
        : projectDetails ? [{ label: parentLabel, to: base + parentTab }, { label: teamDetail ? 'Team details' : 'Project details' }] : null;
    const legacyDiscover = ['#teamup-results', '#teamup-recommended'].includes(hash);
    const arrival = (route === '' || route === '/') && !legacyDiscover;
    useLayoutEffect(() => {
        const target = hash ? document.getElementById(hash.slice(1)) : document.getElementById(arrival ? 'teamup-globe' : 'teamup-view');
        target?.focus({ preventScroll: true });
        if (hash && !arrival) target?.scrollIntoView({ block: 'start', behavior: 'instant' });
        else window.scrollTo({ top: 0, behavior: 'instant' });
    }, [pathname, hash, arrival]);
    return <div className="teamup-workspace teamup-village" data-winter-protect-controls="">
        {!arrival && <header className="village-functional-header" id="teamup-view" tabIndex={-1}>
            <Link className="village-return-plaque" aria-label="Return to Mochi’s Village" style={{ '--village-plaque': `url(${JSON.stringify(villagePlaque)})` }} to={`${base}#teamup-square`}>
                <House size={16} aria-hidden="true" /> Mochi’s Village
            </Link>
        </header>}
        {trail && <Breadcrumbs items={trail} className="teamup-breadcrumbs" />}
        <Routes>
            <Route index element={arrival ? <WinterVillage key={key} /> : <ProjectsPage key="discover" />} />
            <Route path="discover" element={<ProjectsPage key="discover" />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="my-projects" element={<ProjectsPage key="owned" owned />} />
            <Route path="my-projects/:projectId" element={<ProjectDetails />} />
            <Route path="my-teams" element={<MyTeamsPage />} />
            <Route path="my-teams/:projectId" element={<ProjectDetails />} />
            <Route path="projects/new" element={<ProjectWizard key="new" />} />
            <Route path="projects/:projectId" element={<ProjectDetails />} />
            <Route path="projects/:projectId/edit" element={<ProjectWizard key="edit" editing />} />
            <Route path="projects/:projectId/recommendations" element={<LegacyProjectRoute section="recommendations" recruitment />} />
            <Route path="teams/:teamId/availability" element={<LegacyProjectRoute section="availability" />} />
            <Route path="teams/:teamId/meetings" element={<LegacyProjectRoute section="meetings" />} />
            <Route path="*" element={<Empty title="TeamUp page unavailable"><LinkButton to={discoverPath}>Back to Discover</LinkButton></Empty>} />
        </Routes>
    </div>;
}

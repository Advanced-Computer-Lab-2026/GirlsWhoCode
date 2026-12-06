import { FolderKanban, Search, UserRound, Users } from 'lucide-react';
import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useLayoutEffect } from 'react';
import { Breadcrumbs } from '../../components/Breadcrumbs.jsx';
import ProjectWizard from './ProjectWizard.jsx';
import ProfilePage from './ProfilePage.jsx';
import { ProjectDetails, ProjectsPage, TeammatesPage } from './ProjectPages.jsx';
import { AvailabilityPage, MeetingsPage, MyTeamsPage } from './TeamPages.jsx';
import { Empty, LinkButton } from './shared.jsx';
import { base } from './resources.js';
import './teamup.css';
import './discover.css';
import './project-details.css';

const navigation = [
    ['', 'Discover', Search], ['/my-projects', 'My Projects', FolderKanban],
    ['/my-teams', 'My Teams', Users], ['/profile', 'My Collaboration Profile', UserRound],
];

export default function TeamUpWorkspace() {
    const { pathname, state } = useLocation();
    const route = pathname.slice(base.length);
    const project = route.match(/^\/projects\/([^/]+)\/(edit|recommendations)$/);
    const team = route.match(/^\/teams\/[^/]+\/(availability|meetings)$/);
    const ownedDetail = route.startsWith('/my-projects/') || state?.fromOwned;
    const projectDetails = ownedDetail || route.startsWith('/projects/');
    const parentTab = state?.fromTeams ? '/my-teams' : ownedDetail ? '/my-projects' : '';
    const parentLabel = state?.fromTeams ? 'My Teams' : ownedDetail ? 'My Projects' : 'Discover';
    const trail = project ? [{ label: 'My Projects', to: `${base}/my-projects` }, { label: 'Project details', to: `${base}/my-projects/${project[1]}` },
        { label: project[2] === 'edit' ? 'Edit project' : 'Recommended teammates' }]
        : team ? [{ label: 'My Teams', to: `${base}/my-teams` }, { label: team[1] === 'meetings' ? 'Meetings' : 'Common availability' }]
        : route === '/projects/new' ? [{ label: 'My Projects', to: `${base}/my-projects` }, { label: 'Create project' }]
        : projectDetails ? [{ label: parentLabel, to: base + parentTab }, { label: 'Project details' }] : null;
    const nestedTab = team ? '/my-teams' : project || route === '/projects/new' ? '/my-projects' : projectDetails ? parentTab : null;
    useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [pathname]);
    return <div className="teamup-workspace" data-winter-protect-controls="">
        <header className="teamup-workspace-title"><h1>TeamUp</h1></header>
        <nav className="teamup-nav" aria-label="TeamUp workspace">
            {navigation.map(([path, label, Icon]) => <NavLink key={path} to={base + path} end className={nestedTab === path ? "teamup-parent-tab" : undefined}>
                <Icon size={17} aria-hidden="true" /> {label}
            </NavLink>)}
        </nav>
        {trail && <Breadcrumbs items={trail} className="teamup-breadcrumbs" />}
        <Routes>
            <Route index element={<ProjectsPage key="discover" />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="my-projects" element={<ProjectsPage key="owned" owned />} />
            <Route path="my-projects/:projectId" element={<ProjectDetails />} />
            <Route path="my-teams" element={<MyTeamsPage />} />
            <Route path="projects/new" element={<ProjectWizard key="new" />} />
            <Route path="projects/:projectId" element={<ProjectDetails />} />
            <Route path="projects/:projectId/edit" element={<ProjectWizard key="edit" editing />} />
            <Route path="projects/:projectId/recommendations" element={<TeammatesPage />} />
            <Route path="teams/:teamId/availability" element={<AvailabilityPage />} />
            <Route path="teams/:teamId/meetings" element={<MeetingsPage />} />
            <Route path="*" element={<Empty title="TeamUp page unavailable"><LinkButton to={base}>Back to Discover</LinkButton></Empty>} />
        </Routes>
    </div>;
}

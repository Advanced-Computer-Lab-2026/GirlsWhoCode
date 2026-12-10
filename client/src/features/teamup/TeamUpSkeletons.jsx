import { SkeletonLine as Line, SkeletonText } from '../../components/shared/ApprovedSkeletons.jsx';

const repeat = (count, render) => Array.from({ length: count }, (_, i) => render(i));
const block = (width, height = 14) => <Line width={width} height={height} />;
const text = () => <SkeletonText />;
const buttons = () => <div className="teamup-sk-actions">{block(100, 32)}{block(112, 32)}</div>;
const avatar = (size = 46) => <Line width={size} height={size} style={{ borderRadius: '50%', flexShrink: 0 }} />;
const formation = () => <div className="teamup-sk-stack">{block('65%')}{block('100%', 10)}<div className="teamup-sk-actions">{avatar(27)}{avatar(27)}{avatar(27)}</div></div>;
const tags = () => <div className="teamup-sk-actions">{block(65, 24)}{block(85, 24)}{block(55, 24)}</div>;

function Cards({ recommended = false }) {
    return <div className={recommended ? 'teamup-discover-recommendations' : 'teamup-grid'}>
        {repeat(recommended ? 2 : 3, i => <article key={i} className="teamup-panel teamup-card teamup-discover-card">
            <div className="teamup-discover-info teamup-sk-stack">
                <div className="teamup-sk-split">{block(115, 32)}{block(72, 25)}</div>
                {block('70%', 20)}{text()}{block('60%')}{tags()}{block('75%')}
            </div>
            {recommended && <div className="teamup-discover-match">{text()}</div>}
        </article>)}
    </div>;
}

function Rows({ kind }) {
    const owned = kind === 'owned', teams = kind === 'teams', meeting = kind === 'meetings';
    const row = owned ? 'teamup-owned-row' : teams ? 'teamup-membership-row' : meeting ? 'teamup-meeting teamup-sk-meeting' : 'teamup-member-row';
    return <div className={owned ? 'teamup-owned-list' : teams ? 'teamup-membership-list' : meeting ? 'teamup-meeting-rows' : 'teamup-member-list'}>
        {repeat(3, i => <div className={row} key={i}>
            {owned ? block(52, 52) : meeting ? block(90, 70) : teams ? block(52, 52) : avatar()}
            <div className="teamup-sk-stack teamup-sk-grow">{block('70%', 18)}{block('45%')}{owned && <>{tags()}{block('75%')}</>}</div>
            {owned || teams ? <div className="teamup-sk-grow teamup-formation">{formation()}{owned && buttons()}</div> : buttons()}
            {teams && block(18, 18)}
        </div>)}
    </div>;
}

function TableRows({ columns }) {
    return <div className="teamup-work-table"><table><thead><tr>{repeat(columns, i => <th key={i}>{block('70%')}</th>)}</tr></thead>
        <tbody>{repeat(3, i => <tr key={i}>{repeat(columns, j => <td key={j}>{block(j === 0 ? '85%' : '65%', j === columns - 1 ? 26 : 15)}</td>)}</tr>)}</tbody>
    </table></div>;
}

function Availability() {
    return <div className="teamup-sk-stack">
        <div className="teamup-sk-split">{text()}{block(190, 40)}</div>
        {block('100%', 34)}
        <div className="teamup-availability-grid-scroll"><table className="teamup-availability-grid"><thead><tr>{repeat(8, i => <th key={i}>{block('70%')}</th>)}</tr></thead>
            <tbody>{repeat(5, i => <tr key={i}><th>{block('80%')}</th>{repeat(7, j => <td key={j}>{block('85%', 38)}</td>)}</tr>)}</tbody></table></div>
        {tags()}
    </div>;
}

function Work() {
    return <div className="teamup-task-work">
        <div className="teamup-task-overall teamup-sk-stack"><div className="teamup-sk-split">{block(140)}{block(100)}</div>{block('100%', 12)}{block('48%')}</div>
        {buttons()}
        {repeat(2, i => <section className="teamup-task-group" key={i}>
            <div className="teamup-task-group-heading teamup-sk-split"><div className="teamup-sk-grow">{text()}</div>{block(150, 12)}</div>
            <ul className="teamup-task-rows">{repeat(2, j => <li className="teamup-task-row" key={j}>{avatar(22)}<div className="teamup-sk-grow">{text()}</div>{block(90, 28)}<div className="teamup-sk-actions">{avatar(32)}{block(75)}</div></li>)}</ul>
        </section>)}
    </div>;
}

function Candidates() {
    return <div className="teamup-candidate-list">{repeat(2, i => <div key={i} className="teamup-panel teamup-candidate-card">
        <div className="teamup-candidate-top">{avatar()}<div className="teamup-sk-grow">{text()}</div>{block(65, 32)}</div>
        <div className="teamup-candidate-info teamup-sk-stack">{tags()}{block('55%')}</div><div className="teamup-candidate-footer">{block(150)}{block(110, 34)}</div>
    </div>)}</div>;
}

function Profile() {
    return <div className="teamup-profile teamup-profile-summary">
        <aside className="teamup-panel teamup-profile-aside teamup-summary-aside teamup-sk-stack">
            {block('100%', 100)}{avatar(64)}{text()}{formation()}{text()}{block('100%', 36)}
        </aside>
        <section className="teamup-panel teamup-summary-details">
            {repeat(4, i => <div key={i} className="teamup-summary-section teamup-sk-stack">{block('38%', 18)}{i < 3 ? tags() : text()}</div>)}
            <div className="teamup-summary-section">{block(140, 18)}<TableRows columns={2} /></div>
        </section>
        <div className="teamup-panel teamup-summary-privacy">{block('90%')}</div>
    </div>;
}

function Wizard() {
    return <div className="teamup-wizard">
        <div className="teamup-sk-steps">{repeat(4, i => <div className="teamup-sk-stack" key={i}>{avatar(36)}{block('80%')}</div>)}</div>
        <div className="teamup-panel teamup-wizard-form">
            <div className="teamup-wizard-heading">{text()}</div>
            <div className="teamup-wizard-body">{repeat(3, i => <div className="teamup-sk-stack" key={i}>{block(125)}{block('100%', 42)}</div>)}{block('100%', 100)}{tags()}</div>
            <div className="teamup-wizard-footer">{block(90, 36)}{block(170, 36)}</div>
        </div>
    </div>;
}

function Details({ tab, section, workspace }) {
    return <article className={`teamup-panel teamup-announcement teamup-project-details${workspace ? " teamup-project-workspace" : ""}`}>
        <header className="teamup-announcement-head">
            <div className="teamup-detail-identity">{block(58, 58)}<div className="teamup-detail-identity-content teamup-sk-stack">{block(270, 26)}{block(180)}{workspace && buttons()}</div></div>
            <div className="teamup-announcement-facts teamup-sk-stack">{block(90, 25)}{text()}{formation()}</div>
        </header>
        {workspace && <div className="teamup-project-tabs teamup-sk-actions">{repeat(4, i => <Line key={i} width={105} height={34} />)}</div>}
        <div className="teamup-announcement-body">
            {workspace && ['team', 'recruitment', 'applications', 'members'].includes(tab) && <div className="teamup-project-subtabs teamup-sk-actions">{repeat(3, i => <Line key={i} width={110} height={28} />)}</div>}
            {workspace && tab === 'work' ? <Work /> : workspace && ['team', 'members'].includes(tab) ? section === 'availability' ? <Availability /> : section === 'meetings' ? <Rows kind="meetings" /> : <Rows kind="members" />
                : workspace && ['recruitment', 'applications'].includes(tab) ? section === 'recommendations' ? <Candidates /> : <TableRows columns={section === 'invitations' ? 4 : 5} />
                : <div className="teamup-sk-stack">{repeat(3, i => <section key={i} className="teamup-sk-stack">{block(160, 20)}{text()}{i === 2 && tags()}</section>)}</div>}
        </div>
    </article>;
}

export function TeamUpSkeleton({ kind, label, ...options }) {
    let content;
    switch (kind) {
        case 'discover': case 'recommended': content = <Cards recommended={kind === 'recommended'} />; break;
        case 'owned': case 'teams': case 'members': case 'meetings': content = <Rows kind={kind} />; break;
        case 'applications': case 'requests': case 'invitations': content = <TableRows columns={kind === 'applications' ? 5 : 4} />; break;
        case 'work': content = <Work />; break;
        case 'availability': content = <Availability />; break;
        case 'candidate': content = <Candidates />; break;
        case 'profile': content = <Profile />; break;
        case 'wizard': content = <Wizard />; break;
        case 'details': content = <Details {...options} />; break;
        case 'catalog': content = block('48%', 14); break;
        case 'roles': content = <div className="teamup-sk-stack"><div className="teamup-sk-split">{text()}{block(180, 36)}</div><Candidates /></div>; break;
        case 'reschedule': content = block('65%', 18); break;
        default: content = text();
    }
    return <div className="acl-page-skeleton teamup-loading" data-skeleton={kind} role="status" aria-label={label} aria-busy="true"><div aria-hidden="true">{content}</div></div>;
}

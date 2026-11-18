import { Link } from 'react-router-dom';
import { ClipboardList, UsersRound, ArrowUpRight } from 'lucide-react';
import { safeDirectoryReturn } from './coordinatorNavigation.js';

export default function CoordinatorWorkspaceNav({ current, directoryTo = '/coordinator/students', pendingCount }) {
  const candidate = safeDirectoryReturn(directoryTo);
  const directory = candidate.split('?')[0] === '/coordinator/students' ? candidate : '/coordinator/students';
  const pendingTo = directory === '/coordinator/students' ? '/coordinator/pending-work' : `/coordinator/pending-work?${new URLSearchParams({ directoryReturnTo: directory })}`;
  return <nav className="coordinator-workspace-nav" aria-label="Coordinator student workspaces">
    <Link to={directory} aria-current={current === 'directory' ? 'page' : undefined}>
      <UsersRound size={21} aria-hidden="true" />
      <span><strong>Student Directory</strong><small>Find students & review academic records</small></span>
      {current !== 'directory' && <ArrowUpRight size={17} aria-hidden="true" />}
    </Link>
    <Link to={pendingTo} aria-current={current === 'pending' ? 'page' : undefined}>
      <ClipboardList size={21} aria-hidden="true" />
      <span><strong>Pending Work {Number.isFinite(pendingCount) && <span className="coordinator-workspace-count" aria-label={`${pendingCount} outstanding requests across all students`}>{pendingCount}</span>}</strong><small>Monitor requests, blockers & next steps</small></span>
      {current !== 'pending' && <ArrowUpRight size={17} aria-hidden="true" />}
    </Link>
  </nav>;
}

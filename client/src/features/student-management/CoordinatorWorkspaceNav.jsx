import { ClipboardList, UsersRound } from 'lucide-react';
import DirectoryTabs from '../../components/advising/DirectoryTabs.jsx';
import { safeDirectoryReturn } from './coordinatorNavigation.js';

export default function CoordinatorWorkspaceNav({ current, directoryTo = '/coordinator/students', pendingCount }) {
  const candidate = safeDirectoryReturn(directoryTo);
  const directory = candidate.split('?')[0] === '/coordinator/students' ? candidate : '/coordinator/students';
  const pendingTo = directory === '/coordinator/students' ? '/coordinator/pending-work' : `/coordinator/pending-work?${new URLSearchParams({ directoryReturnTo: directory })}`;
  const views = [
    { id: 'directory', label: 'Student Directory', icon: UsersRound, to: directory },
    {
      id: 'pending',
      label: 'Pending Work',
      icon: ClipboardList,
      to: pendingTo,
      count: Number.isFinite(pendingCount) ? pendingCount : undefined,
      countLabel: Number.isFinite(pendingCount) ? `${pendingCount} outstanding requests across all students` : undefined,
    },
  ];

  return <DirectoryTabs views={views} selectedId={current} label="Coordinator student workspaces" />;
}

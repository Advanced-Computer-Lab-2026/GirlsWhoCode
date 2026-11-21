
import { Breadcrumbs } from '../../components/Breadcrumbs.jsx';

export function StudentBreadcrumbs({
  directoryPath,
  onDirectoryClick,
  studentName,
  studentPath,
  currentPage = 'Academic Records',
}) {
  const label = studentName || 'Student Details';

  const items = [
    {
      label: 'Students',
      to: directoryPath,
      onClick: onDirectoryClick,
    },
    {
      label,
      ...(studentPath ? { to: studentPath } : {}),
    },
  ];

  if (studentPath) {
    items.push({ label: currentPage });
  }

  return <Breadcrumbs items={items} />;
}

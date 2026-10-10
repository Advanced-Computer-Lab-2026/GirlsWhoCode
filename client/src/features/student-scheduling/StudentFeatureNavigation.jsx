import { NavLink } from 'react-router-dom';

function linkClass({ isActive }) {
  return [
    'rounded-md px-4 py-2 text-sm font-medium',
    isActive
      ? 'bg-primary text-primary-foreground'
      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
  ].join(' ');
}

export function StudentFeatureNavigation({ actor, studentId }) {
  let schedulePath = '/student/schedule';
  let recordsPath = actor === 'normal_student' ? null : '/student/academic-records';
  let preferencesPath = actor === 'advising_student' ? '/student/scheduling-preferences' : null;

  if (actor === 'advisor' && studentId) {
    schedulePath = `/advisor/students/${encodeURIComponent(studentId)}/schedule`;
    recordsPath = `/advisor/students/${encodeURIComponent(studentId)}/academic-records`;
  } else if (actor === 'coordinator' && studentId) {
    schedulePath = `/coordinator/students/${encodeURIComponent(studentId)}/schedule`;
    recordsPath = `/coordinator/students/${encodeURIComponent(studentId)}/academic-records`;
  } else if (actor === 'administrator' && studentId) {
    schedulePath = `/admin/students/${encodeURIComponent(studentId)}/schedule`;
    recordsPath = null;
  }

  return (
    <nav aria-label="Student schedule navigation" className="flex flex-wrap gap-2">
      <NavLink to={schedulePath} end className={linkClass}>
        Weekly schedule
      </NavLink>
      {recordsPath && (
        <NavLink to={recordsPath} className={linkClass}>
          Academic records
        </NavLink>
      )}
      {preferencesPath && (
        <NavLink to={preferencesPath} className={linkClass}>
          Scheduling preferences
        </NavLink>
      )}
    </nav>
  );
}
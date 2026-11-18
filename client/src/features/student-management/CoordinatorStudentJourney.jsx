import { Link, useLocation, useParams } from 'react-router-dom';
import { useCoordinatorReturn } from './useCoordinatorReturn.js';
import { usePendingWorkReturn } from './usePendingWorkReturn.js';
import { studentProfilePath } from './coordinatorNavigation.js';

export default function CoordinatorStudentJourney({ children }) {
  const { studentId } = useParams();
  const { returnTo, returnState } = useCoordinatorReturn(studentId);
  const pendingOrigin = usePendingWorkReturn();
  const { search } = useLocation();
  // A fresh request-page visit must not inherit an old Pending Work visit.
  const contextReturn = !new URLSearchParams(search).has('returnTo') && returnTo.startsWith('/coordinator/pending-work') ? '/coordinator/students' : returnTo;
  return <>
    <nav className="coordinator-journey-nav" aria-label="Student navigation">
      {pendingOrigin ? <>
        <Link to={pendingOrigin} state={returnState}>← Back to Pending Work</Link>
        <Link to={studentProfilePath(studentId, pendingOrigin)} state={returnState}>View Student Profile</Link>
      </> : <>
        <Link to={studentProfilePath(studentId, contextReturn)} state={returnState}>← Back to Student Profile</Link>
        <Link to={contextReturn} state={returnState}>{contextReturn.startsWith('/coordinator/pending-work') ? 'Return to Pending Work' : 'Return to Student Directory'}</Link>
      </>}
    </nav>
    {children}
  </>;
}

import '../../styles/advising-skeletons.css';
import { ExtraHoursRequestsTable } from './ExtraHoursRequestsTable.jsx';

export function ExtraHoursListSkeleton() {
  return (
    <section className="guc-directory-results acl-directory-sheet" role="status" aria-busy="true">
      <span className="sr-only">Loading extra-hours requests...</span>
      <div aria-hidden="true"><ExtraHoursRequestsTable loading /></div>
    </section>
  );
}

import { GraduationPlanSkeleton } from '../../features/graduation-plan/GraduationPlanSkeleton.jsx';
import { matchPath, useLocation } from 'react-router-dom';
import { SkeletonRows, SkeletonLine } from './ApprovedSkeletons.jsx';
import MatchedTableSkeleton from './MatchedTableSkeleton.jsx';
import CoordinatorTablePageSkeleton from './CoordinatorTablePageSkeleton.jsx';
import { AdvisingPageSkeleton } from '../../features/advising-directory/DirectorySkeletons.jsx';
import { AcademicRecordsLoading, AdvisingStudentRecordsLoading, StudentCurrentCoursesLoading } from '../../features/advising-directory/AcademicRecordsSection.jsx';
import AdvisorPageHeader from '../advising/AdvisorPageHeader.jsx';
import { useAuth } from '../../context/useAuth.js';
import { StudentScheduleHeaderSkeleton, WeeklyTimetableSkeleton, ScheduleListSkeleton } from '../scheduling/WeeklyTimetableSkeleton.jsx';
import { ExtraHoursListSkeleton } from '../../features/extra-hours/ExtraHoursListSkeleton.jsx';
import { ExtraHoursPaymentSkeleton } from '../../features/extra-hours/ExtraHoursPaymentSkeleton.jsx';
import { ExtraHoursStepSkeleton } from '../../features/extra-hours/ExtraHoursStepSkeleton.jsx';
import { ExtraHoursHistorySkeleton, ExtraHoursReadSkeleton } from '../../features/extra-hours/ExtraHoursReadSkeletons.jsx';
import { studentExtraHoursColumns } from '../../features/extra-hours/StudentExtraHoursTable.jsx';
import { walletLedgerColumns } from '../Wallet/FinancialLedger.jsx';
import { getEstimatedViewportPageSize } from '../../features/shared/useViewportPageSize.js';
import { StudentDirectorySkeleton } from '../../features/student-management/StudentDirectorySkeleton.jsx';
import StudentProfileSkeleton from '../../features/student-management/StudentProfileSkeleton.jsx';
import SchedulingWorkspaceSkeleton from '../../features/student-scheduling/SchedulingWorkspaceSkeleton.jsx';
import ProfessionalProfile from '../../features/profile/ProfessionalProfile.jsx';
import { profilePresentation } from '../../features/profile/profilePresentation.js';
import '../../features/extra-hours/student-extra-hours-ledger.css';
import '../Wallet/wallet-refinement.css';
import '../../pages/student-graduation-plan.css';
import '../../pages/student-academic-records-pagination.css';
import '../../pages/coordinator-advising-details.css';
import '../../pages/student-preferences-planner.css';
import '../../features/extra-hours/extra-hours-payment-polish.css';
import PreferencesLoading from '../../features/student-scheduling/PreferencesLoading.jsx';
import { AcademicTermList } from '../AcademicTerms/AcademicTermList.jsx';
import { AcademicTermSummary } from '../AcademicTerms/AcademicTermSummary.jsx';
import { CourseTable } from '../Courses/CourseTable.jsx';
import { CourseSummary } from '../Courses/CourseSummary.jsx';
import { CourseOfferingsList } from '../../features/course-offerings/CourseOfferingsList.jsx';
import '../AcademicTerms/academicTerms.css';
import '../Courses/adminCourses.css';
import '../../features/course-offerings/course-offerings.css';
import '../../features/staff-home/staff-home.css';

const extraColumns = studentExtraHoursColumns.map(column => ['request', 'outcome'].includes(column.key) ? { ...column, skeletonLines: 2 } : column);
const walletColumns = walletLedgerColumns.map(column => ['recordType', 'reference'].includes(column.key) ? { ...column, skeletonLines: 4 } : column);
const columns = labels => labels.map((label, i) => ({ key: String(i), label }));
const requestColumns = ['Student ID', 'Student', 'Course', 'Requested By', 'Submitted (Cairo)', 'Status'];
const match = (pattern, pathname) => Boolean(matchPath({ path: pattern, end: true }, pathname));

function Heading({ title }) {
  return <header className="space-y-2"><h1 className="text-3xl font-semibold tracking-tight">{title}</h1></header>;
}
function ExtraHoursPageSkeleton() {
  return <section className="eh-student-workspace" aria-busy="true">
    <header className="eh-student-workspace-header"><h1>Extra Hours</h1></header>
    <div className="guc-directory-controls guc-directory-filter-panel mt-4"><div className="guc-directory-toolbar flex-wrap"><div className="min-w-0 flex-1"><SkeletonLine height={40}/></div><SkeletonLine width={100} height={36}/><SkeletonLine width={100} height={36}/></div></div>
    <div className="eh-student-list-workspace"><section className="guc-directory-results acl-directory-sheet" aria-label="Extra Hours results">
      <MatchedTableSkeleton embedded columns={extraColumns} rows={getEstimatedViewportPageSize(59)} tableClassName="eh-student-ledger-table" scrollClassName="eh-student-ledger acl-directory-table-scroll" loadingLabel="Loading your Extra Hours requests" />
    </section></div>
  </section>;
}
function WalletSkeleton() {
  return <main className="advisor-directory-page guc-redesigned-directory wallet-page student-page-frame">
    <header className="student-page-header"><div className="student-page-header__copy"><h1>Wallet &amp; Payments</h1><p className="student-page-header__subtitle">Your available balance and Extra Hours financial records.</p></div><section className="wallet-balance student-page-header__aside"><p className="wallet-balance__label">Available balance</p><p className="wallet-balance__amount"><SkeletonLine width="4.5em" height={28}/></p></section></header>
    <div className="guc-directory-controls guc-directory-filter-panel"><div className="guc-directory-toolbar flex-wrap"><div className="min-w-0 flex-1"><SkeletonLine height={40}/></div><SkeletonLine width={100} height={36}/><SkeletonLine width={100} height={36}/></div></div>
    <section className="wallet-history--refined"><MatchedTableSkeleton columns={walletColumns} rows={getEstimatedViewportPageSize(90)} tableClassName="wallet-financial-history-table" scrollClassName="acl-directory-table-scroll" loadingLabel="Loading Wallet financial history"/></section>
  </main>;
}
function ScheduleSkeleton() { return <div className="space-y-4"><StudentScheduleHeaderSkeleton/><WeeklyTimetableSkeleton/></div>; }
function RecordsSkeleton({ search, staff = false, transcript = false }) {
  const params = new URLSearchParams(search);
  let tab = transcript || params.has('year') ? 'transcript' : params.get('tab') || 'registration';
  if (staff && tab === 'completed') tab = 'transcript';
  if (tab === 'electives') tab = 'audit';
  if (!['registration','completed','audit','mandatory-courses','transcript'].includes(tab)) tab = 'registration';
  // The student page's own loading layout, so the route placeholder hands over without a jump.
  if (!staff && !transcript) return <AdvisingStudentRecordsLoading activeTab={tab === 'mandatory-courses' ? 'registration' : tab}/>;
  return <div className="academic-records-page academic-records-page--advising-student space-y-3"><Heading title="Academic Records"/><div className="flex flex-wrap gap-4" aria-hidden="true">{Array.from({length:5},(_,i)=><SkeletonLine key={i} width="7rem" height={30}/>)}</div>{!staff && tab === 'registration' ? <StudentCurrentCoursesLoading/> : <AcademicRecordsLoading studentSection={tab} refined mandatoryTable={staff}/>}</div>;
}
function InboxSkeleton() {
  // Advising Students get the same shared header (and gutter) as the loaded inbox.
  const student = useAuth().user?.role === 'ADVISING_STUDENT';
  return <section className={student ? 'notice-inbox student-page-frame' : 'notice-inbox'}><div className="notice-inbox-main">{student
    ? <AdvisorPageHeader variant="student" title="Notifications" description="Stay updated on requests, assignments, and important system events."/>
    : <Heading title="Notifications"/>}<div className="notice-inbox-workspace"><div className="notice-inbox-surface"><div className="notice-inbox-toolbar flex gap-3">{Array.from({length:3},(_,i)=><SkeletonLine key={i} width="5rem" height={30}/>)}</div><div className="notice-inbox-scroll"><div className="notice-inbox-loading"><section className="notice-inbox-group"><h2><SkeletonLine width="6ch"/></h2><ul>{Array.from({length:10},(_,i)=><li key={i}><div className="notice-inbox-row"><SkeletonLine width={38} height={38}/><span className="notice-inbox-summary space-y-2"><SkeletonLine width="min(22ch, 90%)"/><SkeletonLine width="min(48ch, 85%)" height={12}/></span><span className="notice-inbox-meta"><SkeletonLine width="5ch"/></span></div></li>)}</ul></section></div></div></div></div></div></section>;
}
// Same presentation the Profile page uses while loading (signed-in account, no profile data).
function ProfileSkeleton() { return <ProfessionalProfile {...profilePresentation(useAuth().user ?? null)} loading/>; }
function StaffTable({ labels, title }) { return <CoordinatorTablePageSkeleton eyebrowWidth={0} requestTable rows={10} columns={labels} loadingLabel={`Loading ${title}`}/>; }

// Pure visual route registry. No page component, API call or protected record is rendered.
// Unknown or not-yet-mapped routes deliberately show only a neutral heading placeholder.
export function DestinationContent({ pathname, search = '', hash = '' }) {
  const is = pattern => match(pattern, pathname);
  if (is('/student/extra-hours')) return <ExtraHoursPageSkeleton/>;
  if (is('/student/wallet')) return <WalletSkeleton/>;
  if (is('/student/extra-hours-financial-history')) return <main className="extra-hours eh-financial space-y-4"><div style={{maxWidth:'1100px',margin:'0 auto'}}><Heading title="Extra-Hours Financial History"/><MatchedTableSkeleton columns={columns(['Date','Type','Status','Settlement','Amount','Transaction Reference','Deferred Charge Reference'])} rows={6}/></div></main>;
  if (is('/notifications')) return <InboxSkeleton/>;
  if (is('/profile')) return <ProfileSkeleton/>;
  if (is('/student/my-assigned-advisor')) return <ProfessionalProfile {...profilePresentation(null)} loading/>;
  if (is('/student/academic-records')) return <RecordsSkeleton search={search}/>;
  if (is('/student/scheduling-preferences')) return <PreferencesLoading/>;
  if (is('/student/registered-courses')) return <div className="space-y-4"><Heading title="Registered Courses"/><StudentCurrentCoursesLoading/></div>;
  if (is('/student/graduation-plan') || is('/student/exit-exams')) return <GraduationPlanSkeleton section={is('/student/exit-exams') || hash === '#exit-exam-requests' ? 'decisions' : 'courses'}/>;
  if (is('/student/schedule') || is('/student/request-schedule-swap/:destinationId?') || is('/:portal/students/:studentId/schedule')) return <ScheduleSkeleton/>;
  if (is('/student/swap-requests')) return <ScheduleListSkeleton/>;
  if (is('/student/extra-hours/:requestId/history')) return <ExtraHoursHistorySkeleton/>;
  if (is('/student/extra-hours/:requestId/payment-choice')) return <ExtraHoursPaymentSkeleton variant="timing" embedded={false}/>;
  if (is('/student/extra-hours/:requestId/pay-now')) return <ExtraHoursPaymentSkeleton variant="method" embedded={false}/>;
  if (is('/student/extra-hours/:requestId/deferred-payment')) return <ExtraHoursPaymentSkeleton variant="deferral" embedded={false}/>;
  if (is('/student/extra-hours/:requestId/confirmation')) return <ExtraHoursPaymentSkeleton variant="receipt" embedded={false}/>;
  if (is('/student/extra-hours/:requestId')) return <ExtraHoursReadSkeleton student/>;
  if (is('/advisor/students/:studentId/extra-hours/new')) return <ExtraHoursStepSkeleton step={1}/>;
  if (is('/advisor/students')) return <AdvisingPageSkeleton/>;
  if (is('/advisor/students/:studentId')) return <AdvisingPageSkeleton details/>;
  if (is('/:portal/students/:studentId/academic-records') || is('/:portal/students/:studentId/transcript') || is('/:portal/students/:studentId/mandatory-courses')) return <div className="coordinator-profile-workspace coordinator-profile-redesign coordinator-advising-details"><StudentProfileSkeleton overview={false}/><RecordsSkeleton staff search={is('/:portal/students/:studentId/mandatory-courses') ? '?tab=mandatory-courses' : search} transcript={is('/:portal/students/:studentId/transcript')}/></div>;
  if (is('/:portal/students/:studentId/scheduling-review')) return <SchedulingWorkspaceSkeleton/>;
  if (is('/coordinator/students/:studentId') || is('/admin/students/:studentId')) return <div className="coordinator-profile-workspace coordinator-profile-redesign"><StudentProfileSkeleton/></div>;
  if (is('/coordinator/students') || is('/admin/students')) return <div className="space-y-4"><Heading title="Students"/><StudentDirectorySkeleton showAccountStatus={is('/admin/students')}/></div>;
  if (is('/advisor/extra-hours') || is('/coordinator/extra-hours')) return <div className="space-y-4"><Heading title="Extra Hours"/><ExtraHoursListSkeleton role={is('/advisor/extra-hours')?'advisor':'coordinator'}/></div>;
  if (is('/advisor/extra-hours/:requestId') || is('/coordinator/extra-hours/:requestId')) return <ExtraHoursReadSkeleton/>;
  if (is('/coordinator/mandatory-course-removals') || is('/coordinator/exit-exams')) return <StaffTable labels={requestColumns} title="requests"/>;
  if (is('/advisor/slot-change-requests') || is('/coordinator/slot-change-requests')) return <StaffTable labels={['Student ID','Student Name',...(is('/coordinator/slot-change-requests')?['Advisor']:[]),'Course','Submitted (Cairo)','Status']} title="slot-change requests"/>;
  if (is('/coordinator/graduation-plans') || is('/advisor/graduation-plans')) return <StaffTable labels={['Student ID','Student','Major & GPA','Plan Scope',...(is('/coordinator/graduation-plans')?['Submitted By']:[]),'Submitted (Cairo)','Status']} title="graduation plans"/>;
  if (is('/coordinator/advisors')) return <StaffTable labels={['Advisor Name','GUC Email','Assigned Students','Outstanding Requests','Committee Status','Quick Actions']} title="advisors"/>;
  if (is('/coordinator/extra-hours-financial-records') || is('/admin/extra-hours-financial-records')) return <StaffTable labels={['Student','Student ID','Date (Cairo)','Amount','Type','Status','Settlement','Request No.','Settlement reference']} title="financial records"/>;
  if (is('/admin/academic-terms')) return <main className="advisor-directory-page guc-redesigned-directory guc-attention-page admin-terms-page"><Heading title="Academic Terms"/><div className="admin-terms-overview"><AcademicTermSummary loading/><section className="admin-terms-directory"><AcademicTermList loading terms={[]}/></section></div></main>;
  if (is('/admin/courses')) return <main className="advisor-directory-page guc-redesigned-directory guc-attention-page admin-courses-page"><Heading title="Courses"/><div className="admin-courses-overview"><div className="admin-courses-summary-transition"><CourseSummary loading/></div><CourseTable loading page={1} totalPages={1} total={0}/></div></main>;
  if (is('/admin/course-offerings/view')) return <main className="course-offerings-workspace advisor-directory-page guc-redesigned-directory guc-attention-page admin-terms-page"><Heading title="Course Offerings"/><div className="co-overview"><section className="co-selected-card"><p className="co-eyebrow">SELECTED OFFERING</p><div className="co-summary-skeleton"><span className="co-skeleton co-skeleton-title"/><span className="co-skeleton co-skeleton-name"/><span className="co-skeleton co-skeleton-status"/><div className="co-selected-stats">{Array.from({length:5},(_,i)=><span key={i} className="co-skeleton co-skeleton-stat"/>)}</div></div></section><section className="co-list-card"><div className="co-list-toolbar"><h2>All offerings</h2><SkeletonLine width="12rem" height={36}/></div><CourseOfferingsList loading/></section></div></main>;
  if (is('/advisor/home') || is('/coordinator/home')) return <main className="staff-desk"><header className="staff-desk-page-heading"><h1>Home</h1><SkeletonLine width="14rem"/></header><div className="staff-desk-layout"><div className="staff-desk-main"><div className="staff-desk-top"><section className="staff-desk-panel"><h2>Needs your attention</h2><SkeletonRows count={4}/></section><section className="staff-desk-panel"><SkeletonLine width="10rem" height={20}/><SkeletonRows count={3}/></section></div><section className="staff-desk-panel"><h2>Workload distribution</h2><div className="staff-distribution"><SkeletonLine width={180} height={180} style={{borderRadius:'50%'}}/><SkeletonRows count={3}/></div></section></div><section className="staff-desk-panel"><SkeletonLine width="12rem" height={22}/><div className="grid grid-cols-7 gap-2 py-4">{Array.from({length:35},(_,i)=><SkeletonLine key={i} height={24}/>)}</div><SkeletonRows count={3}/></section></div></main>;
  return <div className="space-y-4" role="status" aria-busy="true" aria-label="Loading requested page"><SkeletonLine width="min(240px, 60%)" height={32}/></div>;
}
export default function DestinationSkeleton() {
  const { pathname, search, hash } = useLocation();
  return <div role="status" aria-label="Loading requested workspace" aria-busy="true"><div inert aria-hidden="true"><DestinationContent pathname={pathname} search={search} hash={hash}/></div></div>;
}

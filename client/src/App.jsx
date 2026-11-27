import { lazy, Suspense } from 'react';
import WinterCompanion from './components/winter/WinterCompanion.jsx';

import { Toaster } from '@/components/ui/sonner';
import {
    BrowserRouter,
    Navigate,
    Route,
    Routes,
    useLocation,
} from 'react-router-dom';
import { StaffBachelorProjectSelectionPage } from './pages/StaffBachelorProjectSelectionPage.jsx';
import ScheduleActivityHistoryPage from './pages/ScheduleActivityHistoryPage.jsx';
import {
    StaffAdvisingStudentDetailsPage,
} from './pages/StaffAdvisingStudentDetailsPage.jsx';

import { AuthProvider } from './context/AuthContext.jsx';
import AppLayout from './layouts/AppLayout.jsx';
import RoleGuard from './components/RoleGuard.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
// An open assignment wizard must be able to hand off after a build replaces its assets.
import CoordinatorStandardScheduleTemplatesPage from './pages/CoordinatorStandardScheduleTemplatesPage.jsx';
import PageLoadingFallback from './components/shared/PageLoadingFallback.jsx';
import { AdvisingPageSkeleton } from './features/advising-directory/DirectorySkeletons.jsx';
import { CoordinatorTablePageSkeleton } from './components/shared/CoordinatorTablePageSkeleton.jsx';

import { StaffBachelorProjectPage } from './pages/StaffBachelorProjectPage.jsx';
import ExtraHoursFinancialHistoryPage from "./pages/ExtraHoursFinancialHistoryPage.jsx";
import ExtraHoursFinancialRecordsPage from "./pages/ExtraHoursFinancialRecordsPage.jsx";
import ExtraHoursFinancialRecordDetailsPage from "./pages/ExtraHoursFinancialRecordDetailsPage.jsx";
// Public pages
const CoordinatorStudentDirectoryPage = lazy(() => import('./pages/CoordinatorStudentDirectoryPage.jsx'));
const CoordinatorStudentProfilePage = lazy(() => import('./pages/CoordinatorStudentProfilePage.jsx'));
const AdminStudentProfilePage = lazy(() => import('./pages/AdminStudentProfilePage.jsx'));
const AdminStudentOverviewRoute = lazy(() => import('./pages/AdminStudentProfilePage.jsx').then(m => ({ default: m.AdminStudentOverviewRoute })));
const CoordinatorStudentOverviewRoute = lazy(() => import('./pages/CoordinatorStudentProfilePage.jsx')
    .then(module => ({ default: module.CoordinatorStudentOverviewRoute })));
const CoordinatorStudentRequests = lazy(() => import('./features/student-management/CoordinatorStudentRequests.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));

const ForgotPassword = lazy(() =>
    import('./pages/ForgotPassword.jsx')
);

const ResetPassword = lazy(() =>
    import('./pages/ResetPassword.jsx')
);



// Shared pages
const NotificationsPage = lazy(() =>
    import('./pages/NotificationsPage.jsx')
);


// Student pages
const ExtraHoursPaymentChoicePage = lazy(() => import('./pages/ExtraHoursPaymentChoicePage.jsx'));
const ExtraHoursConfirmationPage = lazy(() => import('./pages/ExtraHoursConfirmationPage.jsx'));
const ExtraHoursImmediatePaymentPage = lazy(() => import('./pages/ExtraHoursImmediatePaymentPage.jsx'));
const ExtraHoursDeferredPaymentPage = lazy(() => import('./pages/ExtraHoursDeferredPaymentPage.jsx'));
const StudentExtraHoursPage = lazy(() => import('./pages/StudentExtraHoursPage.jsx'));
const ExtraHoursListPage = lazy(() => import('./pages/ExtraHoursPages.jsx').then(module => ({ default: module.ExtraHoursListPage })));
const StudentExtraHoursHistoryPage = lazy(() => import('./features/extra-hours/ExtraHoursHistory.jsx').then(module => ({ default: module.StudentExtraHoursHistoryPage })));
const ExtraHoursDetailsPage = lazy(() => import('./pages/ExtraHoursPages.jsx').then(module => ({ default: module.ExtraHoursDetailsPage })));
const ExtraHoursCreatePage = lazy(() => import('./pages/ExtraHoursPages.jsx').then(module => ({ default: module.ExtraHoursCreatePage })));
const StudentSchedulePage = lazy(() =>
    import('./pages/StudentSchedulePage.jsx')
);

const StudentRegisteredCoursesPage = lazy(() =>
    import('./pages/StudentRegisteredCoursesPage.jsx')
);

const StudentWalletPage = lazy(() =>
    import('./pages/StudentWalletPage.jsx').then((module) => ({
        default: module.StudentWalletPage,
    }))
);

const StudentSwapRequestsPage = lazy(() =>
    import('./pages/StudentSwapRequestsPage.jsx')
);

const AcademicRecordsPage = lazy(() =>
    import('./pages/AcademicRecordsPage.jsx').then((module) => ({
        default: module.AcademicRecordsPage,
    }))
);

const StudentPreferencesPage = lazy(() =>
    import('./pages/StudentPreferencesPage.jsx').then((module) => ({
        default: module.StudentPreferencesPage,
    }))
);

const StudentGraduationPlanPage = lazy(() =>
    import('./pages/StudentGraduationPlanPage.jsx').then((module) => ({
        default: module.StudentGraduationPlanPage,
    }))
);



// Student management
const StudentManagementPage = lazy(() =>
    import('./pages/StudentManagementPage.jsx')
);

const MandatoryCourseCandidatesPage = lazy(() =>
    import('./pages/MandatoryCourseCandidatesPage.jsx')
);

const StaffStudentSchedulingPage = lazy(() =>
    import('./pages/StaffStudentSchedulingPage.jsx').then((module) => ({
        default: module.StaffStudentSchedulingPage,
    }))
);

const StaffSlotChangeRequestsPage = lazy(() =>
  import('./pages/StaffSlotChangeRequestsPage.jsx')
);


// Advisor pages
const AdvisingDirectoryPage = lazy(() =>
    import('./pages/AdvisingDirectoryPage.jsx').then((module) => ({
        default: module.AdvisingDirectoryPage,
    }))
);

const GraduationPlanPage = lazy(() =>
    import('./pages/GraduationPlanPage.jsx').then((module) => ({
        default: module.GraduationPlanPage,
    }))
);


// Coordinator pages
const CoordinatorAdvisorManagementPage = lazy(() =>
    import('./pages/CoordinatorAdvisorManagementPage.jsx')
);

const AddAdvisorPage = lazy(() =>
    import('./pages/AddAdvisorPage.jsx').then((module) => ({
        default: module.AddAdvisorPage,
    }))
);

const RemoveAdvisorPage = lazy(() =>
    import('./pages/RemoveAdvisorPage.jsx').then((module) => ({
        default: module.RemoveAdvisorPage,
    }))
);

const AssignAdvisorPage = lazy(() =>
    import('./pages/AssignAdvisorPage.jsx').then((module) => ({
        default: module.AssignAdvisorPage,
    }))
);

const StudentGroupAssignmentPage = lazy(() =>
    import('./pages/StudentGroupAssignmentPage.jsx')
);

const CoordinatorExitExamsPage = lazy(() =>
    import('./pages/CoordinatorExitExamsPage.jsx').then((module) => ({
        default: module.CoordinatorExitExamsPage,
    }))
);

const CoordinatorGraduationPlansPage = lazy(() =>
    import('./pages/CoordinatorGraduationPlansPage.jsx').then((module) => ({
        default: module.CoordinatorGraduationPlansPage,
    }))
);

const CoordinatorHomePage = lazy(() => import('./pages/CoordinatorHomePage.jsx'));
const AdvisorHomePage = lazy(() => import('./pages/AdvisorHomePage.jsx'));

function LegacyPendingWorkRedirect() {
    const { search } = useLocation();
    const params = new URLSearchParams(search);
    params.set('workflows', '1');
    return <Navigate replace to={`/coordinator/students?${params}`} />;
}

const CoordinatorMandatoryRemovalRequestsPage = lazy(() =>
    import('./pages/CoordinatorMandatoryRemovalRequestsPage.jsx')
);


// Administrator pages
const AdminAcademicTermsPage = lazy(() =>
    import('./pages/AdminAcademicTermsPage.jsx').then((module) => ({
        default: module.AdminAcademicTermsPage,
    }))
);

const AdminCoursesPage = lazy(() =>
    import('./pages/AdminCoursesPage.jsx').then((module) => ({
        default: module.AdminCoursesPage,
    }))
);

const CreateCourseOfferingPage = lazy(() =>
    import('./pages/CreateCourseOfferingPage.jsx').then((module) => ({
        default: module.CreateCourseOfferingPage,
    }))
);

const DuplicateCourseOfferingsPage = lazy(() =>
    import('./pages/DuplicateCourseOfferingsPage.jsx').then(module => ({ default: module.DuplicateCourseOfferingsPage }))
);

const CourseOfferingsPage = lazy(() =>
    import('./pages/CourseOfferingsPage.jsx').then((module) => ({
        default: module.CourseOfferingsPage,
    }))
);


const STUDENT_ROLES = [
    'NORMAL_STUDENT',
    'ADVISING_STUDENT',
];

const ADVISOR_ROLES = ['ADVISOR'];

const COORDINATOR_ROLES = ['COORDINATOR'];

const ADMIN_ROLES = ['ADMINISTRATOR'];


function HomePage() {
    return <Login />;
}


function NotFoundPage() {
    return (
        <main className="min-h-screen bg-background px-8 py-12 text-foreground">
            <h1 className="text-3xl font-semibold tracking-tight">
                Page not found
            </h1>

            <p className="mt-2 text-sm text-muted-foreground">
                The page you requested could not be found.
            </p>
        </main>
    );
}


export default function App() {
    return (
        <BrowserRouter>
            <AuthProvider>
                <WinterCompanion />
                <Suspense fallback={<PageLoadingFallback />}>
                    <Routes>
                        {/* Public routes */}
                        <Route
                            path="/"
                            element={<HomePage />}
                        />

                        <Route
                            path="/login"
                            element={<Login />}
                        />

                        <Route
                            path="/forgot-password"
                            element={<ForgotPassword />}
                        />

                        <Route
                            path="/reset-password"
                            element={<ResetPassword />}
                        />


                        {/* All authenticated pages */}
                        <Route element={<AppLayout />}>
                            {/* Shared routes */}
                            <Route
                                path="/profile"
                                element={<ProfilePage />}
                            />

                            <Route
                                path="/notifications"
                                element={<NotificationsPage />}
                            />


                            {/* Normal and Advising Student routes */}

                            <Route
                                element={
                                    <RoleGuard
                                        roles={STUDENT_ROLES}
                                    />
                                }
                            >
                                <Route
                                    path="/student/academic-records"
                                    element={<AcademicRecordsPage />}
                                />

                                <Route
                                    path="/student/my-assigned-advisor"
                                    element={<Navigate to="/profile" replace />}
                                />

                                <Route
                                    path="/student/schedule"
                                    element={<StudentSchedulePage />}
                                />
                            </Route>


                            {/* Normal Student only */}
                            <Route
                                element={
                                    <RoleGuard
                                        roles={[
                                            'NORMAL_STUDENT',
                                            'ADVISING_STUDENT',
                                        ]}
                                    />
                                }
                            >
                                <Route
                                    path="/student/registered-courses"
                                    element={
                                        <StudentRegisteredCoursesPage />
                                    }
                                />
                            </Route>


                            {/* Normal Student swap requests */}
                            <Route
                                element={
                                    <RoleGuard roles={['NORMAL_STUDENT']} />
                                }
                            >
                                <Route
                                    path="/student/request-schedule-swap/:destinationId?"
                                    element={<StudentSchedulePage key="request-schedule-swap" requestSwap />}
                                />
                                <Route
                                    path="/student/swap-requests"
                                    element={<StudentSwapRequestsPage />}
                                />
                            </Route>


                            {/* Advising Student only */}
                            {/* Advising Student only */}
                            <Route
                                element={
                                    <RoleGuard
                                        roles={['ADVISING_STUDENT']}
                                    />
                                }
                            >
                                <Route
                                    path="/student/scheduling-preferences"
                                    element={<StudentPreferencesPage />}
                                />

                                <Route
                                    path="/student/extra-hours/:requestId/payment-choice"
                                    element={<ExtraHoursPaymentChoicePage />}
                                />
                                <Route path="/student/extra-hours/:requestId/pay-now" element={<ExtraHoursImmediatePaymentPage />} />
                                <Route path="/student/extra-hours" element={<StudentExtraHoursPage />} />
                                <Route path="/student/extra-hours/:requestId/history" element={<StudentExtraHoursHistoryPage />} />
                                <Route path="/student/extra-hours/:requestId" element={<ExtraHoursDetailsPage role="student" />} />
                                <Route path="/student/extra-hours/:requestId/deferred-payment" element={<ExtraHoursDeferredPaymentPage />} />
                                <Route path="/student/extra-hours/:requestId/confirmation" element={<ExtraHoursConfirmationPage />} />

                                <Route
                                    path="/student/wallet"
                                    element={<StudentWalletPage />}
                                />

                                <Route
                                    path="/student/extra-hours-financial-history"
                                    element={<ExtraHoursFinancialHistoryPage />}
                                />

                                <Route
                                    path="/student/graduation-plan"
                                    element={<StudentGraduationPlanPage />}
                                />

                                <Route
                                    path="/student/exit-exams"
                                    element={<Navigate to="/student/graduation-plan#exit-exam-requests" replace />}
                                />
                            </Route>


                            {/* Advisor only */}
                            <Route
                                element={
                                    <RoleGuard
                                        roles={ADVISOR_ROLES}
                                    />
                                }
                            >
                                <Route path="/advisor/home" element={<AdvisorHomePage />} />
                                <Route
                                    path="/advisor/students"
                                    element={<Suspense fallback={<AdvisingPageSkeleton />}><AdvisingDirectoryPage /></Suspense>}
                                />

                                <Route
                                    path="/advisor/extra-hours"
                                    element={
                                        <Suspense fallback={<CoordinatorTablePageSkeleton requestTable rows={6} showPagination={false} columns={["Student", "Extra hours", "Advisor", "Request / decision", "Settlement", "Submitted (Cairo)"]} loadingLabel="Loading extra-hours requests" />}>
                                            <ExtraHoursListPage role="advisor" />
                                        </Suspense>
                                    }
                                />

                                <Route
                                    path="/advisor/extra-hours/:requestId"
                                    element={<ExtraHoursDetailsPage role="advisor" />}
                                />

                                <Route
                                    path="/advisor/students/:studentId/extra-hours/new"
                                    element={<ExtraHoursCreatePage />}
                                />

                                <Route
                                    path="/advisor/bachelor-project"
                                    element={
                                        <StaffBachelorProjectSelectionPage />
                                    }
                                />

                                <Route
                                    path="/advisor/students/:studentId/bachelor-project"
                                    element={<StaffBachelorProjectPage />}
                                />

                                <Route
                                    path="/advisor/students/:studentId"
                                    element={<Suspense fallback={<AdvisingPageSkeleton details />}><AdvisingDirectoryPage /></Suspense>}
                                />

                                <Route
                                    path="/advisor/students/:studentId/academic-records"
                                    element={<AcademicRecordsPage />}
                                />

                                <Route
                                    path="/advisor/students/:studentId/schedule"
                                    element={<StudentSchedulePage />}
                                />

                                <Route
                                    path="/advisor/students/:studentId/scheduling-review"
                                    element={<StaffStudentSchedulingPage />}
                                />

                                <Route
                                    path="/advisor/students/:studentId/mandatory-courses"
                                    element={
                                        <MandatoryCourseCandidatesPage />
                                    }
                                />

                                <Route
                                    path="/advisor/students/:studentId/graduation-plan"
                                    element={<GraduationPlanPage />}
                                />

                                <Route
                                    path="/advisor/graduation-plans"
                                    element={<CoordinatorGraduationPlansPage />}
                                />
                            </Route>

                            <Route
                                path="/advisor/slot-change-requests"
                                element={
                                    <Suspense fallback={<CoordinatorTablePageSkeleton />}>
                                        <StaffSlotChangeRequestsPage
                                            key="advisor-slot-change-requests"
                                            role="advisor"
                                        />
                                    </Suspense>
                                }
                            />


                            {/* Coordinator only */}
                            <Route
                                element={
                                    <RoleGuard
                                        roles={COORDINATOR_ROLES}
                                    />
                                }
                            >
                                <Route
                                    path="/coordinator/extra-hours"
                                    element={
                                        <Suspense fallback={<CoordinatorTablePageSkeleton eyebrowWidth={0} requestTable rows={6} showPagination={false} columns={["Student", "Extra hours", "Advisor", "Request / decision", "Settlement", "Submitted (Cairo)"]} loadingLabel="Loading extra-hours requests" />}>
                                            <ExtraHoursListPage role="coordinator" />
                                        </Suspense>
                                    }
                                />

                                <Route
                                    path="/coordinator/extra-hours/:requestId"
                                    element={<ExtraHoursDetailsPage role="coordinator" />}
                                />

                                <Route
                                    path="/coordinator/extra-hours-financial-records"
                                    element={
                                        <Suspense fallback={<CoordinatorTablePageSkeleton eyebrowWidth={0} />}>
                                            <ExtraHoursFinancialRecordsPage />
                                        </Suspense>
                                    }
                                />

                                <Route
                                    path="/coordinator/advisors"
                                    element={
                                        <Suspense fallback={<CoordinatorTablePageSkeleton eyebrowWidth={0} requestTable rows={6} showPagination={false} columns={["Advisor Name", "GUC Email", "Assigned Students", "Outstanding Requests", "Committee Status", "Quick Actions"]} loadingLabel="Loading advising committee roster" />}>
                                            <CoordinatorAdvisorManagementPage />
                                        </Suspense>
                                    }
                                />

                                <Route
                                    path="/coordinator/slot-change-requests"
                                    element={
                                        <Suspense fallback={<CoordinatorTablePageSkeleton eyebrowWidth={0} requestTable rows={6} showPagination={false} columns={["Student ID", "Student", "Advisor", "Course", "Submitted (Cairo)", "Status"]} loadingLabel="Loading slot-change requests" />}>
                                            <StaffSlotChangeRequestsPage
                                                key="coordinator-slot-change-requests"
                                                role="coordinator"
                                            />
                                        </Suspense>
                                    }
                                />

                                <Route
                                    path="/coordinator/advisors/add"
                                    element={
                                        <Suspense fallback={<CoordinatorTablePageSkeleton eyebrowWidth={0} requestTable rows={6} showPagination={false} columns={["Advisor Name", "GUC Email", "Assigned Students", "Outstanding Requests", "Committee Status", "Quick Actions"]} loadingLabel="Loading advising committee roster" />}>
                                            <CoordinatorAdvisorManagementPage initialTask="add" initialExpanded={true} />
                                        </Suspense>
                                    }
                                />

                                <Route
                                    path="/coordinator/advisors/remove"
                                    element={
                                        <Suspense fallback={<CoordinatorTablePageSkeleton eyebrowWidth={0} requestTable rows={6} showPagination={false} columns={["Advisor Name", "GUC Email", "Assigned Students", "Outstanding Requests", "Committee Status", "Quick Actions"]} loadingLabel="Loading advising committee roster" />}>
                                            <CoordinatorAdvisorManagementPage initialTask="remove" initialExpanded={true} />
                                        </Suspense>
                                    }
                                />

                                <Route
                                    path="/coordinator/advisors/assign"
                                    element={<AssignAdvisorPage />}
                                />

                                <Route
                                    path="/coordinator/students"
                                    element={
                                        <Suspense fallback={<CoordinatorTablePageSkeleton eyebrowWidth={0} />}>
                                            <CoordinatorStudentDirectoryPage />
                                        </Suspense>
                                    }
                                />

                                <Route
                                    path="/coordinator/home"
                                    element={<CoordinatorHomePage />}
                                />

                                <Route
                                    path="/coordinator/pending-work"
                                    element={
                                        <Suspense fallback={<CoordinatorTablePageSkeleton eyebrowWidth={0} />}>
                                            <LegacyPendingWorkRedirect />
                                        </Suspense>
                                    }
                                />


                                <Route
                                    path="/coordinator/mandatory-course-removals"
                                    element={
                                        <Suspense fallback={<CoordinatorTablePageSkeleton eyebrowWidth={0} requestTable rows={6} showPagination={false} columns={["Student ID", "Student", "Course", "Requested By", "Submitted (Cairo)", "Status"]} loadingLabel="Loading mandatory-course removal requests" />}>
                                            <CoordinatorMandatoryRemovalRequestsPage />
                                        </Suspense>
                                    }
                                />

                                <Route
                                    path="/coordinator/bachelor-project"
                                    element={
                                        <StaffBachelorProjectSelectionPage />
                                    }
                                />

                                <Route
                                    path="/coordinator/students/:studentId/bachelor-project"
                                    element={<StaffBachelorProjectPage />}
                                />


                                <Route
                                    path="/coordinator/schedule-activity-history"
                                    element={
                                        <Suspense fallback={<CoordinatorTablePageSkeleton eyebrowWidth={0} />}>
                                            <ScheduleActivityHistoryPage />
                                        </Suspense>
                                    }
                                />

                                <Route path="/coordinator/students/:studentId" element={<CoordinatorStudentProfilePage />}>
                                    <Route index element={<CoordinatorStudentOverviewRoute />} />
                                    <Route path="academic-records" element={<AcademicRecordsPage inStudentWorkspace />} />
                                    <Route path="transcript" element={<AcademicRecordsPage inStudentWorkspace workspaceSection="transcript" />} />
                                    <Route path="schedule" element={<StudentSchedulePage inStudentWorkspace />} />
                                    <Route path="requests" element={<Navigate to=".." replace />} />                                    <Route path="graduation-plan" element={<GraduationPlanPage inStudentWorkspace />} />
                                    <Route path="scheduling-review" element={<StaffStudentSchedulingPage inStudentWorkspace />} />
                                    <Route path="mandatory-courses" element={<></>} />
                                    <Route path="schedule-activity-history" element={<ScheduleActivityHistoryPage inStudentWorkspace />} />
                                </Route>

                                <Route
  path="/coordinator/extra-hours-financial-records/:recordId"
  element={<ExtraHoursFinancialRecordDetailsPage />}
/>

                                <Route
                                    path="/coordinator/student-group-assignment"
                                    element={
                                        <Suspense fallback={<CoordinatorTablePageSkeleton eyebrowWidth={0} />}>
                                            <StudentGroupAssignmentPage />
                                        </Suspense>
                                    }
                                />

                                <Route
                                    path="/coordinator/standard-schedule-templates"
                                    element={<CoordinatorStandardScheduleTemplatesPage />}
                                />

                                <Route
                                    path="/coordinator/exit-exams"
                                    element={
                                        <Suspense fallback={<CoordinatorTablePageSkeleton eyebrowWidth={0} requestTable rows={6} showPagination={false} columns={["Student ID", "Student", "Course", "Requested By", "Submitted (Cairo)", "Status"]} loadingLabel="Loading exit-exam requests" />}>
                                            <CoordinatorExitExamsPage />
                                        </Suspense>
                                    }
                                />

                                <Route
                                    path="/coordinator/graduation-plans"
                                    element={
                                        <Suspense fallback={<CoordinatorTablePageSkeleton eyebrowWidth={0} />}>
                                            <CoordinatorGraduationPlansPage />
                                        </Suspense>
                                    }
                                />
                            </Route>


                            {/* Administrator only */}
                            <Route
                                element={
                                    <RoleGuard
                                        roles={ADMIN_ROLES}
                                    />
                                }
                            >
                                <Route
                                    path="/admin/extra-hours-financial-records"
                                    element={<ExtraHoursFinancialRecordsPage />}
                                />

                                <Route
                                    path="/admin/schedule-activity-history"
                                    element={<ScheduleActivityHistoryPage />}
                                />
                                <Route
  path="/admin/extra-hours-financial-records/:recordId"
  element={<ExtraHoursFinancialRecordDetailsPage />}
/>

                                <Route path="/admin/students/:studentId" element={<AdminStudentProfilePage />}>
                                    <Route index element={<AdminStudentOverviewRoute />} />
                                    <Route path="schedule" element={<StudentSchedulePage inStudentWorkspace />} />
                                    <Route path="schedule-activity-history" element={<ScheduleActivityHistoryPage inStudentWorkspace />} />
                                </Route>

                                <Route
                                    path="/admin/academic-terms"
                                    element={<AdminAcademicTermsPage />}
                                />

                                <Route
                                    path="/admin/courses"
                                    element={<AdminCoursesPage />}
                                />

                                <Route
                                    path="/admin/course-offerings"
                                    element={<CreateCourseOfferingPage />}
                                />

                                <Route
                                    path="/admin/course-offerings/duplicate"
                                    element={<DuplicateCourseOfferingsPage />}
                                />

                                <Route
                                    path="/admin/course-offerings/view"
                                    element={<CourseOfferingsPage />}
                                />

                                <Route
                                    path="/admin/students"
                                    element={<StudentManagementPage />}
                                />


                            </Route>
                        </Route>


                        {/* Inside Coordinator protected routes */}


                        {/* Inside Administrator protected routes */}


                        {/* Unmatched routes */}
                        <Route
                            path="*"
                            element={<NotFoundPage />}
                        />
                    </Routes>
                </Suspense>
                <Toaster position="top-center" closeButton />
            </AuthProvider>
        </BrowserRouter>
    );
}

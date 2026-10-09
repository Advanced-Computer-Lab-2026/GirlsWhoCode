import { lazy, Suspense } from 'react';
import {
    BrowserRouter,
    Route,
    Routes,
} from 'react-router-dom';

import { AuthProvider } from './context/AuthContext.jsx';
import AppLayout from './layouts/AppLayout.jsx';
import AdminRoute from './components/AdminRoute.jsx';
import PageLoadingFallback from './components/shared/PageLoadingFallback.jsx';

// Public pages
const Login = lazy(() => import('./pages/Login.jsx'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword.jsx'));
const ResetPassword = lazy(() => import('./pages/ResetPassword.jsx'));

// Shared pages
const ProfilePage = lazy(() => import('./pages/ProfilePage.jsx'));
const NotificationsPage = lazy(() =>
    import('./pages/NotificationsPage.jsx')
);

// Student pages
const StudentSchedulePage = lazy(() =>
    import('./pages/StudentSchedulePage.jsx')
);

const StudentWalletPage = lazy(() =>
    import('./pages/StudentWalletPage.jsx').then((module) => ({
        default: module.StudentWalletPage,
    }))
);

const AcademicRecordsPage = lazy(() =>
    import('./pages/AcademicRecordsPage.jsx').then((module) => ({
        default: module.AcademicRecordsPage,
    }))
);

const MyAssignedAdvisorPage = lazy(() =>
    import('./pages/MyAssignedAdvisorPage.jsx').then((module) => ({
        default: module.MyAssignedAdvisorPage,
    }))
);

const StudentPreferencesPage = lazy(() =>
    import('./pages/StudentPreferencesPage.jsx').then((module) => ({
        default: module.StudentPreferencesPage,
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

// Advisor pages
const AdvisingDirectoryPage = lazy(() =>
    import('./pages/AdvisingDirectoryPage.jsx').then((module) => ({
        default: module.AdvisingDirectoryPage,
    }))
);

// Coordinator pages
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

const CoordinatorStandardScheduleTemplatesPage = lazy(() =>
    import('./pages/CoordinatorStandardScheduleTemplatesPage.jsx')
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

const CourseOfferingsPage = lazy(() =>
    import('./pages/CourseOfferingsPage.jsx').then((module) => ({
        default: module.CourseOfferingsPage,
    }))
);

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

                        {/* Shared authenticated layout */}
                        <Route element={<AppLayout />}>
                            <Route
                                path="/profile"
                                element={<ProfilePage />}
                            />

                            <Route
                                path="/notifications"
                                element={<NotificationsPage />}
                            />

                            {/* Student routes */}
                            <Route
                                path="/student/academic-records"
                                element={<AcademicRecordsPage />}
                            />

                            <Route
                                path="/student/my-assigned-advisor"
                                element={<MyAssignedAdvisorPage />}
                            />

                            <Route
                                path="/student/schedule"
                                element={<StudentSchedulePage />}
                            />

                            <Route
                                path="/student/wallet"
                                element={<StudentWalletPage />}
                            />

                            <Route
                                path="/student/scheduling-preferences"
                                element={<StudentPreferencesPage />}
                            />

                            {/* Advisor / Coordinator academic records */}
                            <Route
                                path="/advisor/students/:studentId/academic-records"
                                element={<AcademicRecordsPage />}
                            />

                            <Route
                                path="/coordinator/students/:studentId/academic-records"
                                element={<AcademicRecordsPage />}
                            />

                            {/* Student schedules */}
                            <Route
                                path="/advisor/students/:studentId/schedule"
                                element={<StudentSchedulePage />}
                            />

                            <Route
                                path="/coordinator/students/:studentId/schedule"
                                element={<StudentSchedulePage />}
                            />

                            <Route
                                path="/admin/students/:studentId/schedule"
                                element={<StudentSchedulePage />}
                            />

                            {/* Staff scheduling review */}
                            <Route
                                path="/advisor/students/:studentId/scheduling-review"
                                element={<StaffStudentSchedulingPage />}
                            />

                            <Route
                                path="/coordinator/students/:studentId/scheduling-review"
                                element={<StaffStudentSchedulingPage />}
                            />

                            {/* Advisor routes */}
                            <Route
                                path="/advisor/students"
                                element={<AdvisingDirectoryPage />}
                            />

                            <Route
                                path="/advisor/students/:studentId"
                                element={<AdvisingDirectoryPage />}
                            />

                            <Route
                                path="/advisor/students/:studentId/mandatory-courses"
                                element={<MandatoryCourseCandidatesPage />}
                            />

                            {/* Coordinator student routes */}
                            <Route
                                path="/coordinator/students/:studentId/mandatory-courses"
                                element={<MandatoryCourseCandidatesPage />}
                            />

                            {/* Coordinator advisor management */}
                            <Route
                                path="/coordinator/advisors/add"
                                element={<AddAdvisorPage />}
                            />

                            <Route
                                path="/coordinator/advisors/remove"
                                element={<RemoveAdvisorPage />}
                            />

                            <Route
                                path="/coordinator/advisors/assign"
                                element={<AssignAdvisorPage />}
                            />

                            <Route
                                path="/coordinator/student-group-assignment"
                                element={<StudentGroupAssignmentPage />}
                            />

                            <Route
                                path="/coordinator/standard-schedule-templates"
                                element={
                                    <CoordinatorStandardScheduleTemplatesPage />
                                }
                            />

                            {/* Administrator-only management */}
                            <Route element={<AdminRoute />}>
                                <Route
                                    path="/admin/course-offerings"
                                    element={<CreateCourseOfferingPage />}
                                />

                                <Route
                                    path="/admin/course-offerings/view"
                                    element={<CourseOfferingsPage />}
                                />

                                <Route
                                    path="/admin/academic-terms"
                                    element={<AdminAcademicTermsPage />}
                                />

                                <Route
                                    path="/admin/courses"
                                    element={<AdminCoursesPage />}
                                />
                            </Route>

                            {/* Student management */}
                            <Route
                                path="/admin/students"
                                element={<StudentManagementPage />}
                            />

                            <Route
                                path="/coordinator/students"
                                element={<StudentManagementPage />}
                            />
                        </Route>

                        {/* Unmatched routes */}
                        <Route
                            path="*"
                            element={<NotFoundPage />}
                        />
                    </Routes>
                </Suspense>
            </AuthProvider>
        </BrowserRouter>
    );
}
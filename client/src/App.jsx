import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';

import { StudentWalletPage } from './pages/StudentWalletPage.jsx';
import Login from './pages/Login';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';

import { AddAdvisorPage } from './pages/AddAdvisorPage.jsx';
import { RemoveAdvisorPage } from './pages/RemoveAdvisorPage.jsx';
import { AssignAdvisorPage } from './pages/AssignAdvisorPage.jsx';
import { AdvisingDirectoryPage } from './pages/AdvisingDirectoryPage.jsx';

import { AdminAcademicTermsPage } from './pages/AdminAcademicTermsPage.jsx';
import { AdminCoursesPage } from './pages/AdminCoursesPage.jsx';

import ProfilePage from './pages/ProfilePage.jsx';
import { MyAssignedAdvisorPage } from './pages/MyAssignedAdvisorPage.jsx';
import { AcademicRecordsPage } from './pages/AcademicRecordsPage.jsx';
import StudentManagementPage from './pages/StudentManagementPage.jsx';

import StudentSchedulePage from './pages/StudentSchedulePage.jsx';
import MandatoryCourseCandidatesPage from './pages/MandatoryCourseCandidatesPage.jsx';
import NotificationsPage from './pages/NotificationsPage.jsx';

import { StudentPreferencesPage } from './pages/StudentPreferencesPage.jsx';
import { StaffStudentSchedulingPage } from './pages/StaffStudentSchedulingPage.jsx';

import AppLayout from './layouts/AppLayout.jsx';
import RoleGuard from './components/RoleGuard.jsx';

const STUDENT_ROLES = ['NORMAL_STUDENT', 'ADVISING_STUDENT'];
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
    </main>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public routes */}
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          {/* All authenticated pages */}
          <Route element={<AppLayout />}>
            {/* Shared routes */}
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/notifications" element={<NotificationsPage />} />

            {/* Normal and Advising Student routes */}
            <Route element={<RoleGuard roles={STUDENT_ROLES} />}>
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
            </Route>

            {/* Advising Student only */}
            <Route
              element={<RoleGuard roles={['ADVISING_STUDENT']} />}
            >
              <Route
                path="/student/scheduling-preferences"
                element={<StudentPreferencesPage />}
              />
            </Route>

            {/* Advisor only */}
            <Route element={<RoleGuard roles={ADVISOR_ROLES} />}>
              <Route
                path="/advisor/students"
                element={<AdvisingDirectoryPage />}
              />
              <Route
                path="/advisor/students/:studentId"
                element={<AdvisingDirectoryPage />}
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
                element={<MandatoryCourseCandidatesPage />}
              />
            </Route>

            {/* Coordinator only */}
            <Route
              element={<RoleGuard roles={COORDINATOR_ROLES} />}
            >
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
                path="/coordinator/students"
                element={<StudentManagementPage />}
              />
              <Route
                path="/coordinator/students/:studentId/academic-records"
                element={<AcademicRecordsPage />}
              />
              <Route
                path="/coordinator/students/:studentId/schedule"
                element={<StudentSchedulePage />}
              />
              <Route
                path="/coordinator/students/:studentId/scheduling-review"
                element={<StaffStudentSchedulingPage />}
              />
              <Route
                path="/coordinator/students/:studentId/mandatory-courses"
                element={<MandatoryCourseCandidatesPage />}
              />
            </Route>

            {/* Administrator only */}
            <Route element={<RoleGuard roles={ADMIN_ROLES} />}>
              <Route
                path="/admin/academic-terms"
                element={<AdminAcademicTermsPage />}
              />
              <Route
                path="/admin/courses"
                element={<AdminCoursesPage />}
              />
              <Route
                path="/admin/students"
                element={<StudentManagementPage />}
              />
              <Route
                path="/admin/students/:studentId/schedule"
                element={<StudentSchedulePage />}
              />
            </Route>
          </Route>

          {/* Unmatched routes */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
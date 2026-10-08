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
import AppLayout from './layouts/AppLayout.jsx';
import NotificationsPage from './pages/NotificationsPage.jsx';

function HomePage() {
  return <Login />;
}

function NotFoundPage() {
  return (
    <main className="min-h-screen bg-background px-8 py-12 text-foreground">
      <h1 className="text-3xl font-semibold tracking-tight">Page not found</h1>
    </main>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          <Route element={<AppLayout />}>
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/notifications" element={<NotificationsPage />} />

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
            <Route path="/student/wallet" element={<StudentWalletPage />} />

            <Route
              path="/advisor/students/:studentId/academic-records"
              element={<AcademicRecordsPage />}
            />
            <Route
              path="/coordinator/students/:studentId/academic-records"
              element={<AcademicRecordsPage />}
            />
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

            <Route path="/advisor/students" element={<AdvisingDirectoryPage />} />
            <Route
              path="/advisor/students/:studentId"
              element={<AdvisingDirectoryPage />}
            />
            <Route
              path="/advisor/students/:studentId/mandatory-courses"
              element={<MandatoryCourseCandidatesPage />}
            />
            <Route
              path="/coordinator/students/:studentId/mandatory-courses"
              element={<MandatoryCourseCandidatesPage />}
            />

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
              path="/admin/academic-terms"
              element={<AdminAcademicTermsPage />}
            />
            <Route path="/admin/courses" element={<AdminCoursesPage />} />
            <Route
              path="/admin/students"
              element={<StudentManagementPage />}
            />
            <Route
              path="/coordinator/students"
              element={<StudentManagementPage />}
            />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
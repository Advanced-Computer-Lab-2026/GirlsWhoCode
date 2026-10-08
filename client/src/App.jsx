import { BrowserRouter, Route, Routes } from 'react-router-dom';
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
import AdminCourseOfferingsPage from './pages/AdminCourseOfferingsPage.jsx';
import CoordinatorStandardScheduleTemplatesPage from './pages/CoordinatorStandardScheduleTemplatesPage.jsx';
import StudentRegisteredCoursesPage from './pages/StudentRegisteredCoursesPage.jsx';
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
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<Login />} />

        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />

        <Route
          path="/student/academic-records"
          element={<AcademicRecordsPage />}
        />
        <Route
          path="/coordinator/students/:studentId/academic-records"
          element={<AcademicRecordsPage />}
        />
        <Route
          path="/advisor/students/:studentId/academic-records"
          element={<AcademicRecordsPage />}
        />
        <Route
          path="/advisor/students"
          element={<AdvisingDirectoryPage />}
        />
        <Route
          path="/advisor/students/:studentId"
          element={<AdvisingDirectoryPage />}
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

        <Route
          path="/admin/courses"
          element={<AdminCoursesPage />}
        />

        <Route path="/profile" element={<ProfilePage />} />

        <Route
          path="/student/my-assigned-advisor"
          element={<MyAssignedAdvisorPage />}
        />
       <Route
         path="/admin/course-offerings"
        element={<AdminCourseOfferingsPage />}
       />
       <Route
  path="/student/registered-courses"
  element={<StudentRegisteredCoursesPage />}
/>
       <Route
  path="/coordinator/standard-schedule-templates"
  element={<CoordinatorStandardScheduleTemplatesPage />}
/>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { CourseOfferingsPage } from './pages/CourseOfferingsPage';
import { CreateCourseOfferingPage } from './pages/CreateCourseOfferingPage';

function HomePage() {
  return (
    <main className="min-h-screen bg-background px-8 py-12 text-foreground">
      <h1 className="text-3xl font-semibold tracking-tight">
        University Scheduling System
      </h1>
      <Link to="/admin/course-offerings" className="mt-4 inline-block underline">Test Requirement 22: create course offering</Link>
      <Link to="/admin/course-offerings/view" className="mt-4 block underline">View course offerings</Link>
    </main>
  );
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
        <Route path="/admin/course-offerings" element={<CreateCourseOfferingPage />} />
        <Route path="/admin/course-offerings/view" element={<CourseOfferingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}

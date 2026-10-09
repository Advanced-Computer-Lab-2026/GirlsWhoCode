import { Link } from 'react-router-dom';
import { CreateCourseOfferingForm } from '@/features/course-offerings/CreateCourseOfferingForm';
import { LINK_CLASS } from '@/features/course-offerings/offeringPresentation';

export function CreateCourseOfferingPage() {
  return <main className="mx-auto max-w-6xl space-y-6 p-6 text-foreground">
    <nav aria-label="Course Offerings navigation" className="flex flex-wrap gap-4">
      <Link className={LINK_CLASS} to="/admin/courses">← Back to courses</Link>
      <Link className={LINK_CLASS} to="/admin/course-offerings/view">View course offerings</Link>
    </nav>
    <h1 className="text-2xl font-semibold">Create course offering</h1>
    <p className="text-muted-foreground">Enter existing course, term and instructor IDs. Teaching slots use Monday–Sunday and local Africa/Cairo times. Enter curriculum meetings manually.</p>
    <CreateCourseOfferingForm />
  </main>;
}

import '@/features/course-offerings/course-offerings.css';
import { CreateCourseOfferingForm } from '@/features/course-offerings/CreateCourseOfferingForm';
import { Breadcrumbs } from '@/components/Breadcrumbs.jsx';

export function CreateCourseOfferingPage() {
  return <main className="course-offerings-workspace co-create-page space-y-6">
    <Breadcrumbs items={[
      { label: 'Courses', to: '/admin/courses' },
      { label: 'Course Offerings', to: '/admin/course-offerings/view' },
      { label: 'Create Offering' },
    ]} />
    <header className="co-create-header">
    <h1>Create course offering</h1>
    <p className="text-muted-foreground">Select a catalogue course, academic term and instructors by name. Teaching slots use Monday–Sunday and local Africa/Cairo times. Enter curriculum meetings manually.</p>
    </header>
    <CreateCourseOfferingForm />
  </main>;
}

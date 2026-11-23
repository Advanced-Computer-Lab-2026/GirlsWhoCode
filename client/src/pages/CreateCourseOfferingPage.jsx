import '@/features/course-offerings/course-offerings.css';
import { CreateCourseOfferingForm } from '@/features/course-offerings/CreateCourseOfferingForm';
import { Breadcrumbs } from '@/components/Breadcrumbs.jsx';

export function CreateCourseOfferingPage() {
  return <main className="course-offerings-workspace co-create-page">
    <Breadcrumbs items={[
      { label: 'Course Offerings', to: '/admin/course-offerings/view' },
      { label: 'Create Offering' },
    ]} />
    <header className="co-form-heading">
    <h1>Create Course Offering</h1>
    <p className="text-muted-foreground">Configure the course, academic term, eligibility and teaching slots.</p>
    </header>
    <CreateCourseOfferingForm />
  </main>;
}

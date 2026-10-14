import { ArrowLeft, List, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CreateCourseOfferingForm } from '@/features/course-offerings/CreateCourseOfferingForm';
import { LINK_CLASS } from '@/features/course-offerings/offeringPresentation';

export function CreateCourseOfferingPage() {
  return <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 text-foreground">
    <nav aria-label="Course Offerings navigation" className="flex flex-wrap gap-4">
      <Link className={`${LINK_CLASS} inline-flex items-center gap-2`} to="/admin/courses"><ArrowLeft className="size-4" aria-hidden="true" /> Back to courses</Link>
      <Link className={`${LINK_CLASS} inline-flex items-center gap-2`} to="/admin/course-offerings/view"><List className="size-4" aria-hidden="true" /> View course offerings</Link>
    </nav>
    <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight"><Plus className="size-6 text-muted-foreground" aria-hidden="true" />Create course offering</h1>
    <p className="text-muted-foreground">Select a catalogue course, academic term and instructors by name. Teaching slots use Monday–Sunday and local Africa/Cairo times. Enter curriculum meetings manually.</p>
    <CreateCourseOfferingForm />
  </main>;
}

import { AdvisorNavigation } from '../components/Advisors/AdvisorNavigation.jsx';
import { AdvisorAssignmentForm } from '../components/Advisors/AdvisorAssignmentForm.jsx';

export function AssignAdvisorPage() {
  return (
    <main className="min-h-screen bg-background px-8 py-12 text-foreground">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight">
          Advisor Management
        </h1>

        <AdvisorNavigation />

        <section className="mt-8">
          <h2 className="text-2xl font-semibold tracking-tight">
            Assign / Reassign Advisor
          </h2>

          <p className="mt-2 text-muted-foreground">
            Assign an advisor to an advising student or reassign
            the student to a different advisor.
          </p>

          <AdvisorAssignmentForm />
        </section>
      </div>
    </main>
  );
}
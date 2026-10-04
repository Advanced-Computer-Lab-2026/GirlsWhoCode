import { AdvisorNavigation } from '../components/Advisors/AdvisorNavigation.jsx';
import { RemoveAdvisorForm } from '../components/Advisors/RemoveAdvisorForm.jsx';

export function RemoveAdvisorPage() {
  return (
    <main className="min-h-screen bg-background px-8 py-12 text-foreground">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight">
          Advisor Management
        </h1>

        <AdvisorNavigation />

        <section className="mt-8">
          <h2 className="text-2xl font-semibold tracking-tight">
            Remove Advisor
          </h2>

          <p className="mt-2 text-muted-foreground">
            Enter the advisor&apos;s GUC email to remove them from the
            advising system.
          </p>

          <RemoveAdvisorForm />
        </section>
      </div>
    </main>
  );
}
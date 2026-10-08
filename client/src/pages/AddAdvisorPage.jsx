import { AdvisorLookupForm } from '../components/Advisors/AdvisorLookupForm.jsx';
import { AdvisorNavigation } from '../components/Advisors/AdvisorNavigation.jsx';

export function AddAdvisorPage() {
  return (
    <main className="min-h-screen bg-background px-8 py-12 text-foreground">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight">
          Advisor Management
        </h1>

        <AdvisorNavigation />

        <section className="mt-8">
          <h2 className="text-2xl font-semibold tracking-tight">
            Add Advisor
          </h2>

          <p className="mt-2 text-muted-foreground">
            Enter the advisor&apos;s GUC email to find their full name.
          </p>

          <AdvisorLookupForm />
        </section>
      </div>
    </main>
  );
}
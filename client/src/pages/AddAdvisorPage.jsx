import { AdvisorLookupForm } from '../components/Advisors/AdvisorLookupForm.jsx';

export function AddAdvisorPage() {
  return (
    <main className="min-h-screen bg-background px-8 py-12 text-foreground">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight">
          Add Advisor
        </h1>

        <p className="mt-2 text-muted-foreground">
          Enter the advisor&apos;s GUC email to find their full name.
        </p>

        <AdvisorLookupForm />
      </div>
    </main>
  );
}
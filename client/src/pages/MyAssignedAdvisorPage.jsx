import { AdvisorNavigation } from '../components/Advisors/AdvisorNavigation.jsx';
import { MyAssignedAdvisorCard } from '../components/Advisors/MyAssignedAdvisorCard.jsx';

export function MyAssignedAdvisorPage() {
  return (
    <main className="min-h-screen bg-background px-8 py-12 text-foreground">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight">
          Advisor Management
        </h1>

        <AdvisorNavigation />

        <section className="mt-8">
          <h2 className="text-2xl font-semibold tracking-tight">
            My Assigned Advisor
          </h2>

          <p className="mt-2 text-muted-foreground">
            View the name and GUC email of your currently assigned advisor.
          </p>

          <MyAssignedAdvisorCard />
        </section>
      </div>
    </main>
  );
}
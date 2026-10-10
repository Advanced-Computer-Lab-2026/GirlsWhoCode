import { lazy, Suspense } from 'react';
import { UserRoundCog } from 'lucide-react';
import { AdvisorNavigation } from '../components/Advisors/AdvisorNavigation.jsx';
import PageLoadingFallback from '../components/shared/PageLoadingFallback.jsx';

const AdvisorAssignmentForm = lazy(() =>
  import('../components/Advisors/AdvisorAssignmentForm.jsx').then((module) => ({
    default: module.AdvisorAssignmentForm,
  }))
);

export function AssignAdvisorPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary shadow-xs">
            <UserRoundCog className="size-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Advisor Management
            </h1>
            <p className="text-sm text-muted-foreground">
              Assign and reassign academic advisors to student advising portfolios.
            </p>
          </div>
        </div>
      </div>

      <AdvisorNavigation />

      <Suspense fallback={<PageLoadingFallback />}>
        <AdvisorAssignmentForm />
      </Suspense>
    </div>
  );
}
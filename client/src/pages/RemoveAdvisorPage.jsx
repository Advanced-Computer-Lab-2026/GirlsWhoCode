import { lazy, Suspense } from 'react';
import { UserMinus } from 'lucide-react';
import { AdvisorNavigation } from '../components/Advisors/AdvisorNavigation.jsx';
import PageLoadingFallback from '../components/shared/PageLoadingFallback.jsx';

const RemoveAdvisorForm = lazy(() =>
  import('../components/Advisors/RemoveAdvisorForm.jsx').then((module) => ({
    default: module.RemoveAdvisorForm,
  }))
);

export function RemoveAdvisorPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg border border-destructive/20 bg-destructive/10 text-destructive shadow-xs">
            <UserMinus className="size-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Advisor Management
            </h1>
            <p className="text-sm text-muted-foreground">
              Revoke committee appointments and deactivate academic advisor memberships.
            </p>
          </div>
        </div>
      </div>

      <AdvisorNavigation />

      <Suspense fallback={<PageLoadingFallback />}>
        <RemoveAdvisorForm />
      </Suspense>
    </div>
  );
}
import { useEffect, useState, lazy, Suspense } from 'react';
import { CircleUserRound, AlertCircle, RotateCcw } from 'lucide-react';
import { getMyAssignedAdvisor } from '../api/advisingStudents.js';
import { Button } from '../components/ui/button.jsx';
import { SkeletonLine, SkeletonText } from '@/components/shared/ApprovedSkeletons.jsx';

const MyAssignedAdvisorCard = lazy(() =>
  import('../components/Advisors/MyAssignedAdvisorCard.jsx').then((module) => ({
    default: module.MyAssignedAdvisorCard,
  }))
);

function AssignedAdvisorLoading() {
  return <div className="rounded-xl border border-border bg-card overflow-hidden" role="status" aria-busy="true" aria-label="Loading assigned advisor">
    <span className="sr-only">Loading assigned advisor…</span>
    <div className="flex flex-wrap items-center gap-4 border-b border-border p-6" aria-hidden="true"><SkeletonLine width={56} height={56} /><div className="flex-1 space-y-2"><SkeletonLine width="55%" height={22} /><SkeletonLine width="75%" /></div><SkeletonLine width="13ch" height={32} /></div>
    <div className="grid gap-4 p-6 md:grid-cols-2" aria-hidden="true">{Array.from({ length: 2 }, (_, i) => <div key={i} className="rounded-xl border border-border p-4 space-y-3"><SkeletonLine width="45%" /><SkeletonText lines={3} /></div>)}</div>
  </div>;
}

export function MyAssignedAdvisorPage() {
  const [advisor, setAdvisor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');

    async function loadAssignedAdvisor() {
      try {
        const result = await getMyAssignedAdvisor({
          signal: controller.signal,
        });

        setAdvisor(result.data.advisor);
      } catch (err) {
        if (err.name === 'CanceledError') {
          return;
        }

        setError(
          err.response?.data?.error?.message ||
            'Could not load your assigned advisor.',
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadAssignedAdvisor();

    return () => {
      controller.abort();
    };
  }, [reloadKey]);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary shadow-xs">
            <CircleUserRound className="size-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              My Assigned Advisor
            </h1>
            <p className="text-sm text-muted-foreground">
              View and contact your designated academic advisor for curriculum and schedule guidance.
            </p>
          </div>
        </div>
      </div>

      {loading && <AssignedAdvisorLoading />}

      {!loading && error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-5 text-sm text-destructive"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="size-5 shrink-0 text-destructive mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">Unable to load assigned advisor</p>
              <p>{error}</p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setReloadKey((k) => k + 1)}
            className="gap-2 shrink-0"
          >
            <RotateCcw className="size-4" />
            Try again
          </Button>
        </div>
      )}

      {!loading && !error && (
        <Suspense fallback={<AssignedAdvisorLoading />}>
          <MyAssignedAdvisorCard advisor={advisor} />
        </Suspense>
      )}
    </div>
  );
}
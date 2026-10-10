import { useEffect, useState, lazy, Suspense } from 'react';
import { CircleUserRound, AlertCircle, RotateCcw } from 'lucide-react';
import { getMyAssignedAdvisor } from '../api/advisingStudents.js';
import { Button } from '../components/ui/button.jsx';
import PageLoadingFallback from '../components/shared/PageLoadingFallback.jsx';

const MyAssignedAdvisorCard = lazy(() =>
  import('../components/Advisors/MyAssignedAdvisorCard.jsx').then((module) => ({
    default: module.MyAssignedAdvisorCard,
  }))
);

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

      {loading && <PageLoadingFallback />}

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
        <Suspense fallback={<PageLoadingFallback />}>
          <MyAssignedAdvisorCard advisor={advisor} />
        </Suspense>
      )}
    </div>
  );
}
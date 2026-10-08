import { useEffect, useState } from 'react';

import { getMyAssignedAdvisor } from '../api/advisingStudents.js';
import { MyAssignedAdvisorCard } from '../components/Advisors/MyAssignedAdvisorCard.jsx';
import { AdvisorNavigation } from '../components/Advisors/AdvisorNavigation.jsx';
export function MyAssignedAdvisorPage() {
  const [advisor, setAdvisor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    async function loadAssignedAdvisor() {
      try {
        const result = await getMyAssignedAdvisor({
          signal: controller.signal,
        });

        setAdvisor(result.data.advisor);
      } catch (error) {
        if (error.name === 'CanceledError') {
          return;
        }

        setError(
          error.response?.data?.error?.message ||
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
  }, []);

  return (
    <main className="min-h-screen bg-background px-8 py-12 text-foreground">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-semibold tracking-tight">
          My Assigned Advisor
        </h1>

        <p className="mt-2 text-muted-foreground">
          View the name and GUC email of your currently assigned advisor.
        </p>
        <AdvisorNavigation />
        <div className="mt-8">
          {loading && (
            <p className="text-sm text-muted-foreground">
              Loading your assigned advisor...
            </p>
          )}

          {!loading && error && (
            <p className="text-sm text-destructive">
              {error}
            </p>
          )}

          {!loading && !error && (
            <MyAssignedAdvisorCard advisor={advisor} />
          )}
        </div>
      </div>
    </main>
  );
}
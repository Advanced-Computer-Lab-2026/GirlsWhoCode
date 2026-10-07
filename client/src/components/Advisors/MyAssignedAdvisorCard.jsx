import { useEffect, useState } from 'react';
import { Mail, UserRound } from 'lucide-react';

import { getMyAssignedAdvisor } from '../../services/advisorService.js';

export function MyAssignedAdvisorCard() {
  const [advisor, setAdvisor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadAssignedAdvisor() {
      try {
        const result = await getMyAssignedAdvisor();
        setAdvisor(result.advisor);
      } catch (error) {
        setError(error.message);
      } finally {
        setLoading(false);
      }
    }

    loadAssignedAdvisor();
  }, []);

  if (loading) {
    return (
      <p className="mt-6 text-sm text-muted-foreground">
        Loading your assigned advisor...
      </p>
    );
  }

  if (error) {
    return (
      <p className="mt-6 text-sm text-destructive">
        {error}
      </p>
    );
  }

  if (!advisor) {
    return (
      <p className="mt-6 text-sm text-muted-foreground">
        You do not currently have an assigned advisor.
      </p>
    );
  }

  return (
    <div className="mt-6 rounded-lg border border-border p-6">
      <div className="flex items-start gap-3">
        <UserRound
          className="mt-1 h-5 w-5 text-muted-foreground"
          aria-hidden="true"
        />

        <div>
          <p className="text-sm text-muted-foreground">Name</p>
          <p className="font-medium text-foreground">
            {advisor.fullName}
          </p>
        </div>
      </div>

      <div className="mt-5 flex items-start gap-3">
        <Mail
          className="mt-1 h-5 w-5 text-muted-foreground"
          aria-hidden="true"
        />

        <div>
          <p className="text-sm text-muted-foreground">GUC Email</p>
          <p className="font-medium text-foreground">
            {advisor.gucEmail}
          </p>
        </div>
      </div>
    </div>
  );
}
import { useState } from 'react';

import { Button } from '../ui/button.jsx';
import { lookupAdvisor } from '../../services/advisorService.js';
import { AdvisorLookupResult } from './AdvisorLookupResult.jsx';

export function AdvisorLookupForm() {
  const [gucEmail, setGucEmail] = useState('');
  const [advisor, setAdvisor] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    setLoading(true);
    setError('');
    setAdvisor(null);

    try {
      const data = await lookupAdvisor(gucEmail);
      setAdvisor(data);
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-8">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <label
            htmlFor="gucEmail"
            className="text-sm font-medium text-foreground"
          >
            Advisor GUC Email
          </label>

          <input
            id="gucEmail"
            name="gucEmail"
            type="email"
            value={gucEmail}
            onChange={(event) => setGucEmail(event.target.value)}
            placeholder="advisor@guc.edu.eg"
            required
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-foreground"
          />
        </div>

        <Button type="submit" disabled={loading}>
          {loading ? 'Searching...' : 'Search Advisor'}
        </Button>
      </form>

      {error && (
        <p className="mt-4 text-sm text-destructive">
          {error}
        </p>
      )}

      <AdvisorLookupResult advisor={advisor} />
    </div>
  );
}
import { useState } from 'react';

import { Button } from '../ui/button.jsx';
import { removeAdvisor } from '../../services/advisorService.js';
import { RemoveAdvisorResult } from './RemoveAdvisorResult.jsx';

export function RemoveAdvisorForm() {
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
      const data = await removeAdvisor(gucEmail);

      setAdvisor(data);
      setGucEmail('');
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
            htmlFor="removeAdvisorEmail"
            className="text-sm font-medium text-foreground"
          >
            Advisor GUC Email
          </label>

          <input
            id="removeAdvisorEmail"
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
          {loading ? 'Removing...' : 'Remove Advisor'}
        </Button>
      </form>

      {error && (
        <p className="mt-4 text-sm text-destructive">
          {error}
        </p>
      )}

      <RemoveAdvisorResult advisor={advisor} />
    </div>
  );
}
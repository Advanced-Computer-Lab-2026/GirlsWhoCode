import { useState } from 'react';

import { Button } from '../ui/button.jsx';
import {
  lookupAdvisor,
  addAdvisor,
} from '../../services/advisorService.js';
import { AdvisorLookupResult } from './AdvisorLookupResult.jsx';

export function AdvisorLookupForm() {
  const [gucEmail, setGucEmail] = useState('');
  const [advisor, setAdvisor] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    setLoading(true);
    setError('');
    setSuccess('');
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

  async function handleAddAdvisor() {
    if (!advisor || adding) return;

    setAdding(true);
    setError('');
    setSuccess('');

    try {
      const result = await addAdvisor(advisor.gucEmail);

setAdvisor(result);
setSuccess(`${result.fullName} was added to the advising system.`);
    } catch (error) {
      setError(error.message || 'Unable to add advisor.');
    } finally {
      setAdding(false);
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
            onChange={(event) => {
              setGucEmail(event.target.value);
              setAdvisor(null);
              setSuccess('');
              setError('');
            }}
            placeholder="advisor@guc.edu.eg"
            required
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-foreground"
          />
        </div>

        <Button type="submit" disabled={loading || adding}>
          {loading ? 'Searching...' : 'Search Advisor'}
        </Button>
      </form>

      {error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {error}
        </p>
      )}

      <AdvisorLookupResult advisor={advisor} />

      {advisor && !success && (
        <Button
          type="button"
          onClick={handleAddAdvisor}
          disabled={adding || loading}
          className="mt-4"
        >
          {adding ? 'Adding Advisor...' : 'Confirm Add Advisor'}
        </Button>
      )}

      {success && (
        <p role="status" className="mt-4 text-sm text-foreground">
          {success}
        </p>
      )}
    </div>
  );
}
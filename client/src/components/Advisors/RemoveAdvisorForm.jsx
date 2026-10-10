import { useState } from 'react';

import { Button } from '../ui/button.jsx';
import { removeAdvisor } from '../../services/advisorService.js';
import { RemoveAdvisorResult } from './RemoveAdvisorResult.jsx';
import {
  getAdvisorDraft,
  setAdvisorDraft,
} from './advisorDraftStore.js';

export function RemoveAdvisorForm() {
  const draft = getAdvisorDraft('remove');
  const [gucEmail, setGucEmail] = useState(draft.gucEmail || '');
  const [advisor, setAdvisor] = useState(draft.advisor || null);
  const [error, setError] = useState(draft.error || '');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    setLoading(true);
    setError('');
    setAdvisor(null);
    setAdvisorDraft('remove', { error: '', advisor: null });

    try {
      const data = await removeAdvisor(gucEmail.trim());

      setAdvisor(data);
      setGucEmail('');
      setAdvisorDraft('remove', { advisor: data, gucEmail: '', error: '' });
    } catch (err) {
      setError(err.message);
      setAdvisorDraft('remove', { error: err.message, advisor: null });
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
            onChange={(event) => {
              const val = event.target.value;
              setGucEmail(val);
              setAdvisor(null);
              setError('');
              setAdvisorDraft('remove', { gucEmail: val, advisor: null, error: '' });
            }}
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
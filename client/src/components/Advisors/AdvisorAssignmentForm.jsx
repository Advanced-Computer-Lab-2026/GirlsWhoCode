import { useState } from 'react';

import { Button } from '../ui/button.jsx';
import { assignAdvisor } from '../../services/advisorService.js';
import { AdvisorAssignmentResult } from './AdvisorAssignmentResult.jsx';

export function AdvisorAssignmentForm() {
  const [studentGucEmail, setStudentGucEmail] = useState('');
  const [advisorGucEmail, setAdvisorGucEmail] = useState('');

  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    setLoading(true);
    setError('');
    setResult(null);

    try {
      const data = await assignAdvisor(
        studentGucEmail,
        advisorGucEmail,
      );

      setResult(data);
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
            htmlFor="studentGucEmail"
            className="text-sm font-medium text-foreground"
          >
            Advising Student GUC Email
          </label>

          <input
            id="studentGucEmail"
            name="studentGucEmail"
            type="email"
            value={studentGucEmail}
            onChange={(event) =>
              setStudentGucEmail(event.target.value)
            }
            placeholder="student@student.guc.edu.eg"
            required
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-foreground"
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor="advisorGucEmail"
            className="text-sm font-medium text-foreground"
          >
            Advisor GUC Email
          </label>

          <input
            id="advisorGucEmail"
            name="advisorGucEmail"
            type="email"
            value={advisorGucEmail}
            onChange={(event) =>
              setAdvisorGucEmail(event.target.value)
            }
            placeholder="advisor@guc.edu.eg"
            required
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-foreground"
          />
        </div>

       <Button type="submit" disabled={loading}>
        {loading ? 'Saving...' : 'Assign / Reassign Advisor'}
        </Button>
    </form>

      {error && (
        <p className="mt-4 text-sm text-destructive">
          {error}
        </p>
      )}

      <AdvisorAssignmentResult result={result} />
    </div>
  );
}
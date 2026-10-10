import { useState } from 'react';

import { Button } from '../ui/button.jsx';
import { assignAdvisor } from '../../services/advisorService.js';
import { AdvisorAssignmentResult } from './AdvisorAssignmentResult.jsx';
import {
  getAdvisorDraft,
  setAdvisorDraft,
} from './advisorDraftStore.js';

export function AdvisorAssignmentForm() {
  const draft = getAdvisorDraft('assign');
  const [studentGucEmail, setStudentGucEmail] = useState(draft.studentGucEmail || '');
  const [advisorGucEmail, setAdvisorGucEmail] = useState(draft.advisorGucEmail || '');
  const [result, setResult] = useState(draft.result || null);
  const [error, setError] = useState(draft.error || '');
  const [pendingAction, setPendingAction] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();

    if (pendingAction) return;

    const action = event.nativeEvent.submitter?.value;

    if (!['assign', 'reassign'].includes(action)) {
      setError('Please select Assign or Reassign.');
      return;
    }

    setPendingAction(action);
    setError('');
    setResult(null);
    setAdvisorDraft('assign', { error: '', result: null });

    try {
      const data = await assignAdvisor(
        studentGucEmail.trim(),
        advisorGucEmail.trim(),
        action,
      );

      setResult(data);
      setAdvisorDraft('assign', { result: data, error: '' });
    } catch (err) {
      setError(err.message);
      setAdvisorDraft('assign', { error: err.message, result: null });
    } finally {
      setPendingAction(null);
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
            onChange={(event) => {
              const val = event.target.value;
              setStudentGucEmail(val);
              setError('');
              setAdvisorDraft('assign', { studentGucEmail: val, error: '' });
            }}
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
            onChange={(event) => {
              const val = event.target.value;
              setAdvisorGucEmail(val);
              setError('');
              setAdvisorDraft('assign', { advisorGucEmail: val, error: '' });
            }}
            placeholder="advisor@guc.edu.eg"
            required
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-foreground"
          />
        </div>

        <div className="flex flex-wrap gap-3">
          <Button
            type="submit"
            name="action"
            value="assign"
            disabled={pendingAction !== null}
          >
            {pendingAction === 'assign' ? 'Assigning...' : 'Assign Advisor'}
          </Button>

          <Button
            type="submit"
            name="action"
            value="reassign"
            variant="outline"
            disabled={pendingAction !== null}
          >
            {pendingAction === 'reassign'
              ? 'Reassigning...'
              : 'Reassign Advisor'}
          </Button>
        </div>
      </form>

      {error && (
        <p className="mt-4 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      <AdvisorAssignmentResult result={result} />
    </div>
  );
}

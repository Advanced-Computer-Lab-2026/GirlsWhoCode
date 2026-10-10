import { useState } from 'react';
import {
  GraduationCap,
  Mail,
  UserPlus,
  RefreshCw,
  AlertCircle,
  LoaderCircle,
} from 'lucide-react';
import { Button } from '../ui/button.jsx';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '../ui/card.jsx';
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
    <Card className="border-border bg-card">
      <CardHeader>
        <CardTitle className="text-xl">Assign or Reassign Advisor</CardTitle>
        <CardDescription>
          Allocate an active academic advisor to an advising student or transfer the student to a new advisor.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label
                htmlFor="studentGucEmail"
                className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Advising Student GUC Email
              </label>

              <div className="relative">
                <GraduationCap className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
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
                  className="w-full h-10 rounded-md border border-border bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="advisorGucEmail"
                className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Advisor GUC Email
              </label>

              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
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
                  className="w-full h-10 rounded-md border border-border bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button
              type="submit"
              name="action"
              value="assign"
              disabled={pendingAction !== null}
              className="gap-2"
            >
              {pendingAction === 'assign' ? (
                <>
                  <LoaderCircle className="size-4 animate-spin" />
                  Assigning...
                </>
              ) : (
                <>
                  <UserPlus className="size-4" />
                  Assign Advisor
                </>
              )}
            </Button>

            <Button
              type="submit"
              name="action"
              value="reassign"
              variant="outline"
              disabled={pendingAction !== null}
              className="gap-2"
            >
              {pendingAction === 'reassign' ? (
                <>
                  <LoaderCircle className="size-4 animate-spin" />
                  Reassigning...
                </>
              ) : (
                <>
                  <RefreshCw className="size-4" />
                  Reassign Advisor
                </>
              )}
            </Button>
          </div>
        </form>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
          >
            <AlertCircle className="size-5 shrink-0 text-destructive mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">Unable to update assignment</p>
              <p>{error}</p>
            </div>
          </div>
        )}

        <AdvisorAssignmentResult result={result} />
      </CardContent>
    </Card>
  );
}

import { useState } from 'react';
import {
  UserMinus,
  Mail,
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
    <Card className="border-border bg-card">
      <CardHeader>
        <CardTitle className="text-xl">Revoke Advisor Membership</CardTitle>
        <CardDescription>
          Enter the advisor&apos;s official GUC email address to revoke their advising committee privileges and deactivate their advising role.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label
              htmlFor="removeAdvisorEmail"
              className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Advisor GUC Email
            </label>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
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
                  placeholder="name@guc.edu.eg"
                  required
                  className="w-full h-10 rounded-md border border-border bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                />
              </div>

              <Button
                type="submit"
                variant="destructive"
                disabled={loading}
                className="gap-2 shrink-0"
              >
                {loading ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" />
                    Removing...
                  </>
                ) : (
                  <>
                    <UserMinus className="size-4" />
                    Remove Advisor
                  </>
                )}
              </Button>
            </div>
          </div>
        </form>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
          >
            <AlertCircle className="size-5 shrink-0 text-destructive mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">Unable to remove advisor</p>
              <p>{error}</p>
            </div>
          </div>
        )}

        <RemoveAdvisorResult advisor={advisor} />
      </CardContent>
    </Card>
  );
}
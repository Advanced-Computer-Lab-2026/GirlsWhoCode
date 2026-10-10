import { useState } from 'react';
import {
  Search,
  Mail,
  UserPlus,
  CheckCircle2,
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
import {
  lookupAdvisor,
  addAdvisor,
} from '../../services/advisorService.js';
import { AdvisorLookupResult } from './AdvisorLookupResult.jsx';
import {
  getAdvisorDraft,
  setAdvisorDraft,
} from './advisorDraftStore.js';

export function AdvisorLookupForm() {
  const draft = getAdvisorDraft('add');
  const [gucEmail, setGucEmail] = useState(draft.gucEmail || '');
  const [advisor, setAdvisor] = useState(draft.advisor || null);
  const [error, setError] = useState(draft.error || '');
  const [success, setSuccess] = useState(draft.success || '');
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    setLoading(true);
    setError('');
    setSuccess('');
    setAdvisor(null);
    setAdvisorDraft('add', { error: '', success: '', advisor: null });

    try {
      const data = await lookupAdvisor(gucEmail.trim());
      setAdvisor(data);
      setAdvisorDraft('add', { advisor: data, error: '', success: '' });
    } catch (err) {
      setError(err.message);
      setAdvisorDraft('add', { error: err.message, advisor: null });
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
      const successMsg = `${result.fullName} was added to the advising system.`;
      setSuccess(successMsg);
      setAdvisorDraft('add', { advisor: result, success: successMsg, error: '' });
    } catch (err) {
      const errorMsg = err.message || 'Unable to add advisor.';
      setError(errorMsg);
      setAdvisorDraft('add', { error: errorMsg });
    } finally {
      setAdding(false);
    }
  }

  return (
    <Card className="border-border bg-card">
      <CardHeader>
        <CardTitle className="text-xl">Search & Register Advisor</CardTitle>
        <CardDescription>
          Enter the advisor&apos;s official GUC email address to locate their profile and add them to the active academic advising committee.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label
              htmlFor="gucEmail"
              className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Advisor GUC Email
            </label>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="gucEmail"
                  name="gucEmail"
                  type="email"
                  value={gucEmail}
                  onChange={(event) => {
                    const val = event.target.value;
                    setGucEmail(val);
                    setAdvisor(null);
                    setSuccess('');
                    setError('');
                    setAdvisorDraft('add', {
                      gucEmail: val,
                      advisor: null,
                      success: '',
                      error: '',
                    });
                  }}
                  placeholder="name@guc.edu.eg"
                  required
                  className="w-full h-10 rounded-md border border-border bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                />
              </div>

              <Button
                type="submit"
                disabled={loading || adding}
                className="gap-2 shrink-0"
              >
                {loading ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" />
                    Searching...
                  </>
                ) : (
                  <>
                    <Search className="size-4" />
                    Search Advisor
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
              <p className="font-semibold">Unable to process request</p>
              <p>{error}</p>
            </div>
          </div>
        )}

        {advisor && (
          <div className="space-y-4 pt-2 border-t border-border">
            <AdvisorLookupResult advisor={advisor} />

            {!success && (
              <div className="flex justify-end pt-2">
                <Button
                  type="button"
                  onClick={handleAddAdvisor}
                  disabled={adding || loading}
                  className="gap-2"
                >
                  {adding ? (
                    <>
                      <LoaderCircle className="size-4 animate-spin" />
                      Adding Advisor...
                    </>
                  ) : (
                    <>
                      <UserPlus className="size-4" />
                      Confirm Add Advisor
                    </>
                  )}
                </Button>
              </div>
            )}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-lg border border-primary/20 bg-primary/10 p-4 text-sm text-primary"
          >
            <CheckCircle2 className="size-5 shrink-0 text-primary mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-primary">Advisor Successfully Added</p>
              <p>{success}</p>
              <p className="text-xs text-muted-foreground">
                An automated email notification has been dispatched to the advisor.
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
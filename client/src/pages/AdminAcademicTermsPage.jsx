import { ArrowLeft, Plus } from 'lucide-react';
import AdvisorPageHeader from '../components/advising/AdvisorPageHeader.jsx';
import { AcademicTermSummary } from '../components/AcademicTerms/AcademicTermSummary.jsx';
import '../components/AcademicTerms/academicTerms.css';
import {
  useCallback,
  useEffect,
  useState,
} from 'react';

import {
  AcademicTermForm,
} from '../components/AcademicTerms/AcademicTermForm.jsx';

import {
  AcademicTermList,
} from '../components/AcademicTerms/AcademicTermList.jsx';

import {
  Button,
} from '../components/ui/button.jsx';

import {
  createAcademicTerm,
  getAcademicTermById,
  getAcademicTerms,
  updateAcademicTerm,
} from '../services/academicTermService.js';

function toDateInputValue(value) {
  if (!value) {
    return '';
  }

  return value.slice(0, 10);
}

function termToFormValues(term) {
  return {
    academicYear:
      term.academicYear ?? '',

    season:
      term.season ?? 'WINTER',

    registrationStartDate:
      toDateInputValue(
        term.registrationStartDate,
      ),

    registrationEndDate:
      toDateInputValue(
        term.registrationEndDate,
      ),

    termStartDate:
      toDateInputValue(
        term.termStartDate,
      ),

    termEndDate:
      toDateInputValue(
        term.termEndDate,
      ),

    teachingStartDate:
      toDateInputValue(
        term.teachingStartDate,
      ),

    teachingEndDate:
      toDateInputValue(
        term.teachingEndDate,
      ),

    advisingDeadline:
      toDateInputValue(
        term.advisingDeadline,
      ),

    wholeScheduleSwapDeadline:
      toDateInputValue(
        term.wholeScheduleSwapDeadline,
      ),
  };
}

export function AdminAcademicTermsPage() {
  const [mode, setMode] =
    useState('list');

  const [feedback, setFeedback] = useState('');

  const [terms, setTerms] =
    useState([]);

  const [
    selectedTerm,
    setSelectedTerm,
  ] = useState(null);

  const [loading, setLoading] =
    useState(true);

  const [
    detailsLoading,
    setDetailsLoading,
  ] = useState(false);

  const [error, setError] =
    useState('');

  const loadTerms = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const result =
        await getAcademicTerms();

      setTerms(result);
      // Keep the selected term when it still exists; otherwise select the
      // first term in the API list, without inventing an "active" term.
      setSelectedTerm((current) =>
        result.find((term) => term._id === current?._id) ?? result[0] ?? null,
      );
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) return loadTerms();
    });
    return () => { cancelled = true; };
  }, [loadTerms]);

  function handleAddTerm() {
    setFeedback('');
    setError('');
    setMode('create');
  }

  async function handleCreate(
    termData,
  ) {
    const createdTerm =
      await createAcademicTerm(
        termData,
      );

    await loadTerms();
    setSelectedTerm(createdTerm);

    setMode('list');

    setFeedback('Academic term created successfully.');
    return createdTerm;
  }

  function handleSelectTerm(term) {
    // Row selection is read-only: it must never open the edit form or mutate data.
    setSelectedTerm(term);
    setFeedback('');
  }

  async function handleEditTerm() {
    if (!selectedTerm) return;
    setFeedback('');
    setDetailsLoading(true);
    setError('');

    try {
      const fullTerm =
        await getAcademicTermById(
          selectedTerm._id,
        );

      setSelectedTerm(fullTerm);

      setMode('edit');
    } catch (error) {
      setError(error.message);
    } finally {
      setDetailsLoading(false);
    }
  }

  async function handleUpdate(
    termData,
  ) {
    if (!selectedTerm) {
      throw new Error(
        'No academic term selected.',
      );
    }

    const updatedTerm =
      await updateAcademicTerm(
        selectedTerm._id,
        termData,
      );

    setSelectedTerm(
      updatedTerm,
    );

    await loadTerms();

    return updatedTerm;
  }

  function handleBackToTerms() {
    setError('');
    setMode('list');
  }

  return (
    <main className="bg-background p-4 text-foreground sm:p-6 lg:p-8">
      <div className="mx-auto max-w-6xl">
        <AdvisorPageHeader
          eyebrow="ADMINISTRATOR PORTAL"
          title="Academic Terms"
          description="Create, review, and update academic terms and deadlines."
        />

        {feedback && <p role="status" className="mt-4 rounded-md border border-border bg-muted/30 p-3 text-sm">{feedback}</p>}

        <section className="mt-6">
          {mode === 'list' && (
            <>
              <div className="admin-terms-toolbar">
                <div>
                  <h2>Academic terms overview</h2>
                  <p>Select a term to review its dates and deadlines.</p>
                </div>
                <Button type="button" onClick={handleAddTerm}>
                  <Plus aria-hidden="true" className="size-4" />
                  Add Academic Term
                </Button>
              </div>

              <AcademicTermSummary
                term={selectedTerm}
                loading={loading}
                onEdit={handleEditTerm}
                disabled={detailsLoading}
              />

              <section className="mt-6 rounded-lg border border-border bg-card p-4 sm:p-6">
                <AcademicTermList
                  terms={terms}
                  loading={
                    loading ||
                    detailsLoading
                  }
                  error={error}
                  selectedTermId={selectedTerm?._id}
                  onSelectTerm={handleSelectTerm}
                />
              </section>
            </>
          )}

          {mode === 'create' && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={
                  handleBackToTerms
                }
              >
                <ArrowLeft aria-hidden="true" className="size-4" /> Back to Academic Terms
              </Button>

              <div className="mt-6">
                <AcademicTermForm
                  title="Create Academic Term"
                  submitLabel="Create Term"
                  onSubmit={
                    handleCreate
                  }
                />
              </div>
            </>
          )}

          {mode === 'edit' &&
            selectedTerm && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={
                    handleBackToTerms
                  }
                >
                  <ArrowLeft aria-hidden="true" className="size-4" /> Back to Academic Terms
                </Button>

                <div className="mt-6">
                  <AcademicTermForm
                    key={
                      selectedTerm._id
                    }
                    title={`Edit ${selectedTerm.academicYear} — ${selectedTerm.season}`}
                    submitLabel="Update Term"
                    onSubmit={
                      handleUpdate
                    }
                    initialValues={termToFormValues(
                      selectedTerm,
                    )}
                  />
                </div>
              </>
            )}

          {error &&
            mode !== 'list' && (
              <p role="alert" className="mt-4 rounded-md border border-destructive p-3 text-sm text-destructive">
                {error}
              </p>
            )}
        </section>
      </div>
    </main>
  );
}

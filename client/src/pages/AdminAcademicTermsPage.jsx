import {
  useCallback,
  useEffect,
  useState,
} from 'react';

import {
  AdminNavigation,
} from '../components/Admin/AdminNavigation.jsx';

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
    setSelectedTerm(null);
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

    setMode('list');

    return createdTerm;
  }

  async function handleSelectTerm(
    term,
  ) {
    setDetailsLoading(true);
    setError('');

    try {
      const fullTerm =
        await getAcademicTermById(
          term._id,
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
    setSelectedTerm(null);
    setError('');
    setMode('list');
  }

  return (
    <main className="min-h-screen bg-background px-8 py-12 text-foreground">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-3xl font-semibold tracking-tight">
          Admin Management
        </h1>

        <AdminNavigation />

        <section className="mt-8">
          {mode === 'list' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-semibold tracking-tight">
                    Academic Terms
                  </h2>

                  <p className="mt-2 text-muted-foreground">
                    View, create, and
                    update academic terms.
                  </p>
                </div>

                <Button
                  type="button"
                  onClick={
                    handleAddTerm
                  }
                >
                  Add Academic Term
                </Button>
              </div>

              <section className="mt-8 rounded-lg border border-border bg-background p-6">
                <AcademicTermList
                  terms={terms}
                  loading={
                    loading ||
                    detailsLoading
                  }
                  error={error}
                  onSelectTerm={
                    handleSelectTerm
                  }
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
                ← Back to Academic Terms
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
                  ← Back to Academic Terms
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
              <p className="mt-4 text-sm text-destructive">
                {error}
              </p>
            )}
        </section>
      </div>
    </main>
  );
}
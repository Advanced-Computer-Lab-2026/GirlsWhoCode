import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Plus } from 'lucide-react';
import AdvisorPageHeader from '../components/advising/AdvisorPageHeader.jsx';
import { AcademicTermSummary } from '../components/AcademicTerms/AcademicTermSummary.jsx';
import { AcademicTermList } from '../components/AcademicTerms/AcademicTermList.jsx';
import { AcademicTermForm } from '../components/AcademicTerms/AcademicTermForm.jsx';
import { Button } from '../components/ui/button.jsx';
import {
  createAcademicTerm,
  getAcademicTermById,
  getAcademicTerms,
  updateAcademicTerm,
} from '../services/academicTermService.js';
import '../components/AcademicTerms/academicTerms.css';

function termToFormValues(term) {
  const date = (value) => (value ? String(value).slice(0, 10) : '');
  return {
    academicYear: term.academicYear ?? '',
    season: term.season ?? 'WINTER',
    registrationStartDate: date(term.registrationStartDate),
    registrationEndDate: date(term.registrationEndDate),
    termStartDate: date(term.termStartDate),
    termEndDate: date(term.termEndDate),
    teachingStartDate: date(term.teachingStartDate),
    teachingEndDate: date(term.teachingEndDate),
    advisingDeadline: date(term.advisingDeadline),
    wholeScheduleSwapDeadline: date(term.wholeScheduleSwapDeadline),
  };
}

export function AdminAcademicTermsPage() {
  const [mode, setMode] = useState('list');
  const [terms, setTerms] = useState([]);
  const [selectedTerm, setSelectedTerm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const loadTerms = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await getAcademicTerms();
      setTerms(result);
      setSelectedTerm((current) =>
        result.find((term) => term._id === current?._id) ?? result[0] ?? null,
      );
    } catch (loadError) {
      setError(loadError.message || 'Unable to load academic terms.');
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

  function handleSelectTerm(term) {
    setSelectedTerm(term);
    setFeedback('');
  }

  function handleAddTerm() {
    setMode('create');
    setFeedback('');
    setError('');
  }

  async function handleCreate(data) {
    const created = await createAcademicTerm(data);
    await loadTerms();
    setSelectedTerm(created);
    setMode('list');
    setFeedback('Academic term created successfully.');
    return created;
  }

  async function handleEditTerm() {
    if (!selectedTerm) return;
    setFeedback('');
    setError('');
    setDetailsLoading(true);
    try {
      const fullTerm = await getAcademicTermById(selectedTerm._id);
      setSelectedTerm(fullTerm);
      setMode('edit');
    } catch (detailsError) {
      setError(detailsError.message || 'Unable to load the selected term.');
    } finally {
      setDetailsLoading(false);
    }
  }

  async function handleUpdate(data) {
    if (!selectedTerm) throw new Error('No academic term selected.');
    const updated = await updateAcademicTerm(selectedTerm._id, data);
    setSelectedTerm(updated);
    await loadTerms();
    setMode('list');
    setFeedback('Academic term updated successfully.');
    return updated;
  }

  function handleCancel() {
    setError('');
    setMode('list');
  }

  const createButton = (
    <Button type="button" className="admin-terms-add-button" onClick={handleAddTerm}>
      <Plus aria-hidden="true" className="size-4" /> Add Academic Term
    </Button>
  );

  return (
    <main className="advisor-directory-page guc-redesigned-directory guc-attention-page admin-terms-page">
      {mode === 'list' && (
        <AdvisorPageHeader
          eyebrow="ADMINISTRATOR PORTAL"
          title="Academic Terms"
          description="Create, update, and review academic terms and deadlines."
          action={createButton}
        />
      )}

      {feedback && mode === 'list' && (
        <div role="status" className="admin-terms-feedback">{feedback}</div>
      )}

      {mode === 'list' && (
        <div className="admin-terms-overview">
          <AcademicTermSummary
            term={selectedTerm}
            loading={loading}
            disabled={detailsLoading}
            onEdit={handleEditTerm}
          />
          <section className="admin-terms-directory" aria-label="All academic terms">
            <AcademicTermList
              terms={terms}
              loading={loading || detailsLoading}
              error={error}
              selectedTermId={selectedTerm?._id}
              onSelectTerm={handleSelectTerm}
            />
            {error && (
              <Button type="button" variant="outline" onClick={loadTerms} className="admin-terms-retry">Retry loading terms</Button>
            )}
          </section>
        </div>
      )}

      {mode !== 'list' && (
        <section className="admin-terms-editor-workspace">
          <header className="admin-terms-editor-heading">
            <button type="button" className="admin-terms-editor-breadcrumb" onClick={handleCancel}>
              <ArrowLeft aria-hidden="true" className="size-4" /> Academic Terms
              <span aria-hidden="true">/</span>
              <span>{mode === 'create' ? 'Create' : 'Edit'}</span>
            </button>
            <div className="admin-terms-editor-heading-main">
              <h1>{mode === 'create' ? 'Create Academic Term' : 'Edit Academic Term'}</h1>
              <p>{mode === 'create' ? 'Add a new academic term with its key dates and deadlines.' : 'Update the selected academic term’s dates and deadlines.'}</p>
              {mode === 'edit' && selectedTerm && (
                <span className="admin-terms-editor-identity">
                  {selectedTerm.season?.charAt(0)}{selectedTerm.season?.slice(1).toLowerCase()} {selectedTerm.academicYear}
                </span>
              )}
            </div>
          </header>
          <AcademicTermForm
            key={mode === 'edit' ? selectedTerm?._id : 'create'}
            title={mode === 'create' ? 'Create Academic Term' : 'Edit Academic Term'}
            submitLabel={mode === 'create' ? 'Create Term' : 'Save Changes'}
            initialValues={mode === 'edit' ? termToFormValues(selectedTerm) : undefined}
            onSubmit={mode === 'create' ? handleCreate : handleUpdate}
            onCancel={handleCancel}
          />
          {error && <p role="alert" className="admin-terms-form-error">{error}</p>}
        </section>
      )}
    </main>
  );
}

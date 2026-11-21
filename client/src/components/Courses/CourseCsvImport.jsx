import { useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  CheckCircle2, CircleAlert, FileSpreadsheet, Info, ListChecks, LoaderCircle,
  Upload, X,
} from 'lucide-react';
import { Button } from '../ui/button.jsx';

const EXPECTED_COLUMNS = [
  'courseCode', 'name', 'creditHours', 'courseType', 'faculty', 'major',
  'recommendedSemester', 'offeringSeason', 'prerequisites',
];

const FIELD_LABELS = {
  courseCode: 'Course code',
  name: 'Course name',
  creditHours: 'Credit hours',
  courseType: 'Course type',
  faculty: 'Faculty',
  major: 'Major',
  recommendedSemester: 'Recommended semester',
  offeringSeason: 'Offering season',
  offeringSeasons: 'Offering seasons',
  prerequisites: 'Prerequisites',
};

function friendlyRowError(item) {
  const field = String(item.field ?? '');
  const message = String(item.message ?? '').trim();
  const label = FIELD_LABELS[field] ?? field;

  // Preserve meaningful validation messages, but translate library diagnostics
  // that are not understandable to administrators.
  if (field === 'creditHours' && (/\bNaN\b/i.test(message) || /expected number/i.test(message))) {
    return 'Enter a valid number of credit hours.';
  }
  if (field === 'recommendedSemester' && (/\bNaN\b/i.test(message) || /expected number/i.test(message))) {
    return 'Enter a valid recommended semester number, or leave it blank.';
  }
  if (/expected number/i.test(message) && /received (nan|undefined|null)/i.test(message)) {
    return `Enter a valid number for ${label.toLowerCase()}.`;
  }
  if (/invalid input: expected number/i.test(message)) {
    return `Enter a valid number for ${label.toLowerCase()}.`;
  }
  if (/invalid input: expected string/i.test(message)) {
    return `Enter a valid value for ${label.toLowerCase()}.`;
  }
  if (/invalid input: expected/i.test(message)) {
    return `Check the value for ${label.toLowerCase()}.`;
  }
  if (/^too small:/i.test(message)) {
    return `${label} is below the allowed minimum.`;
  }
  if (/^too big:/i.test(message)) {
    return `${label} exceeds the allowed maximum.`;
  }
  return message || `Check ${label.toLowerCase()}.`;
}

export function CourseCsvImport({ onImport }) {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [dragged, setDragged] = useState(false);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  function selectFile(selected) {
    setFile(selected || null);
    setFeedback(null);
  }

  async function submit(event) {
    event.preventDefault();
    if (loading) return;
    setFeedback(null);
    if (!file) {
      toast.error('Please choose a CSV file.');
      return;
    }
    if (!file.name.toLowerCase().endsWith('.csv')) {
      toast.error('Please choose a file with the .csv extension.');
      return;
    }
    setLoading(true);
    try {
      const imported = await onImport(file);
      setFeedback({ type: 'success', data: imported });
      toast.success('Courses imported successfully.');
    } catch (error) {
      const errors = Array.isArray(error.rowErrors) ? error.rowErrors : [];
      setFeedback({ type: 'error', rows: errors, message: errors.length ? 'No courses were imported. Correct the listed rows and try again.' : (error.message || 'Unable to import courses. Please try again.') });
      toast.error('Course import failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="admin-courses-import admin-courses-import-redesign">
      <form onSubmit={submit} aria-busy={loading}>
          <div className="admin-courses-import-layout">
            <div className="admin-courses-import-left">
              <div
                className={`admin-courses-upload-zone ${dragged ? 'is-dragging' : ''}`}
                onDragOver={(event) => { event.preventDefault(); if (!loading) setDragged(true); }}
                onDragLeave={() => setDragged(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragged(false);
                  if (!loading) selectFile(event.dataTransfer.files?.[0]);
                }}
              >
                <Upload size={38} aria-hidden="true" />
                <h2>Drag and drop a CSV file here</h2>
                <p>or <button type="button" disabled={loading} onClick={() => inputRef.current?.click()}>click to browse</button></p>
                <input
                  ref={inputRef}
                  id="course-csv-file"
                  className="sr-only"
                  type="file"
                  accept=".csv,text/csv"
                  disabled={loading}
                  onChange={(event) => selectFile(event.target.files?.[0])}
                />
                {file && (
                  <div className="admin-courses-file">
                    <FileSpreadsheet size={18} aria-hidden="true" />
                    <span>{file.name}</span>
                    <button type="button" aria-label="Remove file" disabled={loading} onClick={() => {
                      selectFile(null);
                      if (inputRef.current) inputRef.current.value = '';
                    }}><X size={15} /></button>
                  </div>
                )}
              </div>
              <div className="admin-courses-accepted-format">
                <FileSpreadsheet size={18} aria-hidden="true" />
                <span>Accepted format: CSV</span>
              </div>
              <div className="admin-courses-import-left-footer">
                <Button type="submit" className="admin-courses-orange-button" disabled={loading || !file}>
                  {loading ? <LoaderCircle size={16} className="animate-spin" /> : <Upload size={16} />}
                  {loading ? 'Importing…' : 'Start Import'}
                </Button>
              </div>
            </div>
            <div className="admin-courses-import-guide">
              <div className="admin-courses-guide-card">
                <span className="admin-courses-guide-icon"><FileSpreadsheet aria-hidden="true" /></span>
                <div>
                  <h2>Required Columns</h2>
                  <p>Your CSV must include the following columns:</p>
                  <div className="admin-courses-column-list">{EXPECTED_COLUMNS.join(', ')}</div>
                  <p className="admin-courses-guide-note">The recommended semester field can be left empty.</p>
                </div>
              </div>
              <div className="admin-courses-guide-card">
                <span className="admin-courses-guide-icon"><ListChecks aria-hidden="true" /></span>
                <div>
                  <h2>Formatting Tips</h2>
                  <ul>
                    <li>Use <code>|</code> to separate multiple seasons or prerequisites within the same cell.</li>
                    <li>To assign a course to multiple faculty/major combinations, add a separate row for each combination using the same course code.</li>
                  </ul>
                </div>
              </div>
              <div className="admin-courses-guide-card">
                <span className="admin-courses-guide-icon"><Info aria-hidden="true" /></span>
                <div>
                  <h2>Before You Import</h2>
                  <p>If any row has an error, no courses will be imported. You'll see the errors so you can fix your file and try again.</p>
                </div>
              </div>
            </div>
          </div>
          {feedback?.type === 'success' && (
            <div className="admin-courses-import-result admin-courses-import-result--success" role="status" aria-live="polite">
              <CheckCircle2 size={22} aria-hidden="true" />
              <div className="admin-courses-import-result-content">
                <strong>Import completed successfully</strong>
                <p>Your course catalogue has been updated.</p>
                <div className="admin-courses-import-counts">
                  <span>Created <strong>{feedback.data.created ?? 0}</strong></span>
                  <span>Updated <strong>{feedback.data.updated ?? 0}</strong></span>
                  <span>Total <strong>{feedback.data.total ?? ((feedback.data.created ?? 0) + (feedback.data.updated ?? 0))}</strong></span>
                </div>
                <p className="admin-courses-result-hint">To import another CSV, choose a new file above.</p>
              </div>
            </div>
          )}
          {feedback?.type === 'error' && (
            <div className="admin-courses-import-result admin-courses-import-result--error" role="alert">
              <CircleAlert size={22} aria-hidden="true" />
              <div className="admin-courses-import-result-content">
                <strong>Import unsuccessful</strong>
                <p>{feedback.message}</p>
                {feedback.rows.length > 0 && (
                  <ul>{feedback.rows.map((item, index) => (
                    <li key={`${item.row}-${item.field}-${index}`}>
                      {item.row != null ? `Row ${item.row}` : 'CSV file'}
                      {item.field ? ` · ${FIELD_LABELS[item.field] ?? item.field}` : ''}: {friendlyRowError(item)}
                    </li>
                  ))}</ul>
                )}
              </div>
            </div>
          )}
        </form>
    </section>
  );
}

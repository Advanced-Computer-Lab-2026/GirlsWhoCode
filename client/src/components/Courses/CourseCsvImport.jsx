import { useState } from 'react';
import { Upload, LoaderCircle } from 'lucide-react';

import { Button } from '../ui/button.jsx';

const EXPECTED_COLUMNS =
  'courseCode, name, creditHours, courseType, faculty, major, recommendedSemester, offeringSeason, prerequisites';

export function CourseCsvImport({
  onImport,
}) {
  const [file, setFile] =
    useState(null);

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState('');

  const [
    rowErrors,
    setRowErrors,
  ] = useState([]);

  const [result, setResult] =
    useState(null);

  function handleFileChange(
    event,
  ) {
    const selectedFile =
      event.target.files?.[0] ??
      null;

    setFile(selectedFile);
    setError('');
    setRowErrors([]);
    setResult(null);
  }

  async function handleSubmit(
    event,
  ) {
    event.preventDefault();

    setError('');
    setRowErrors([]);
    setResult(null);

    if (!file) {
      setError(
        'Please choose a CSV file.',
      );

      return;
    }

    if (
      !file.name
        .toLowerCase()
        .endsWith('.csv')
    ) {
      setError(
        'Please choose a file with the .csv extension.',
      );

      return;
    }

    setLoading(true);

    try {
      const importResult =
        await onImport(file);

      setResult(importResult);
    } catch (importError) {
      setError(
        importError.message,
      );

      setRowErrors(
        importError.rowErrors ??
          [],
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-lg border border-border bg-card p-4 sm:p-6">
      <h2 className="text-xl font-semibold">
        Import Courses from CSV
      </h2>

      <p className="mt-2 text-sm text-muted-foreground">
        Upload a CSV file to create
        new course codes and update
        existing course codes. If any
        row is invalid, no rows are
        imported.
      </p>

      <div id="csv-columns" className="mt-5 rounded-md border border-border bg-muted/30 p-4">
        <p className="text-sm font-medium">
          Required columns
        </p>

        <p className="mt-2 break-words font-mono text-sm text-muted-foreground">
          {EXPECTED_COLUMNS}
        </p>

        <p className="mt-3 text-sm text-muted-foreground">
          Use{' '}
          <span className="font-mono">
            |
          </span>{' '}
          between multiple offering
          seasons or multiple
          prerequisite course codes. For multiple curriculum placements, repeat the course code on separate rows with the same shared course details and different faculty/major combinations. Recommended semester may be blank.
          Example:{' '}
          <span className="font-mono">
            WINTER|SPRING
          </span>{' '}
          and{' '}
          <span className="font-mono">
            CSEN401|MATH301
          </span>
          .
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        aria-busy={loading}
        className="mt-6 space-y-4"
      >
        <div className="space-y-2">
          <label
            htmlFor="course-csv-file"
            className="text-sm font-medium"
          >
            CSV File
          </label>

          <input
            id="course-csv-file"
            type="file"
            accept=".csv,text/csv"
            disabled={loading}
            aria-describedby="csv-columns"
            onChange={
              handleFileChange
            }
            className="block w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <Button
          type="submit"
          disabled={loading}
        >
          {loading ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Upload aria-hidden="true" className="size-4" />}
          {loading
            ? 'Importing...'
            : 'Import Courses'}
        </Button>
      </form>

      {error && (
        <div role="alert" className="mt-5 rounded-md border border-destructive p-4">
          <p className="text-sm font-medium text-destructive">
            {error}
          </p>

          {rowErrors.length >
            0 && (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-destructive">
              {rowErrors.map(
                (
                  rowError,
                  index,
                ) => (
                  <li
                    key={`${rowError.row}-${rowError.field}-${index}`}
                  >
                    Row{' '}
                    {
                      rowError.row
                    }{' '}
                    —{' '}
                    {
                      rowError.field
                    }
                    :{' '}
                    {
                      rowError.message
                    }
                  </li>
                ),
              )}
            </ul>
          )}
        </div>
      )}

      {result && (
        <div role="status" className="mt-5 rounded-md border border-border p-4">
          <p className="text-sm font-medium">
            {result.message}
          </p>

          <p className="mt-2 text-sm text-muted-foreground">
            Created:{' '}
            {result.created} ·
            Updated:{' '}
            {result.updated} ·
            Total: {result.total}
          </p>
        </div>
      )}
    </section>
  );
}
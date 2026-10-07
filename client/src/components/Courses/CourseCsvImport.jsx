import { useState } from 'react';

import { Button } from '../ui/button.jsx';

const EXPECTED_COLUMNS =
  'courseCode, name, creditHours, courseType, facultyOrMajor, recommendedSemester, offeringSeason, prerequisites';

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
    <section className="rounded-lg border border-border bg-background p-6">
      <h3 className="text-xl font-semibold">
        Import Courses from CSV
      </h3>

      <p className="mt-2 text-sm text-muted-foreground">
        Upload a CSV file to create
        new course codes and update
        existing course codes. If any
        row is invalid, no rows are
        imported.
      </p>

      <div className="mt-5 rounded-md border border-border p-4">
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
          prerequisite course codes.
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
            onChange={
              handleFileChange
            }
            className="block w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
          />
        </div>

        <Button
          type="submit"
          disabled={loading}
        >
          {loading
            ? 'Importing...'
            : 'Import Courses'}
        </Button>
      </form>

      {error && (
        <div className="mt-5 rounded-md border border-destructive p-4">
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
        <div className="mt-5 rounded-md border border-border p-4">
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
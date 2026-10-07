import { useState } from 'react';

import { AdminNavigation } from '../components/Admin/AdminNavigation.jsx';
import { AcademicTermForm } from '../components/AcademicTerms/AcademicTermForm.jsx';
import { Button } from '../components/ui/button.jsx';

import {
  createAcademicTerm,
  getAcademicTerm,
  updateAcademicTerm,
} from '../services/academicTermService.js';

function isValidAcademicYear(academicYear) {
  const match = /^(\d{4})\/(\d{4})$/.exec(academicYear);

  if (!match) return false;

  const startYear = Number(match[1]);
  const endYear = Number(match[2]);

  return endYear === startYear + 1;
}

function toDateInputValue(value) {
  if (!value) return '';

  return value.slice(0, 10);
}

export function AdminAcademicTermsPage() {
  const [lookupYear, setLookupYear] = useState('');
  const [lookupSeason, setLookupSeason] = useState('WINTER');

  const [selectedTerm, setSelectedTerm] = useState(null);

  const [lookupError, setLookupError] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);

  async function handleCreate(termData) {
    return createAcademicTerm(termData);
  }

  async function handleFindTerm(event) {
    event.preventDefault();

    setLookupError('');
    setSelectedTerm(null);

    if (!isValidAcademicYear(lookupYear)) {
      setLookupError(
        'Academic year must use consecutive years in YYYY/YYYY format, for example 2026/2027.',
      );
      return;
    }

    setLookupLoading(true);

    try {
      const term = await getAcademicTerm(
        lookupYear,
        lookupSeason,
      );

      setSelectedTerm(term);
    } catch (error) {
      setLookupError(error.message);
    } finally {
      setLookupLoading(false);
    }
  }

  async function handleUpdate(termData) {
    if (!selectedTerm) {
      throw new Error(
        'Please find an academic term first.',
      );
    }

    const updatedTerm = await updateAcademicTerm(
      selectedTerm._id,
      termData,
    );

    setSelectedTerm(updatedTerm);

    return updatedTerm;
  }

  return (
    <main className="min-h-screen bg-background px-8 py-12 text-foreground">
      <div className="mx-auto max-w-4xl">
        <h1 className="text-3xl font-semibold tracking-tight">
          Admin Management
        </h1>

        <AdminNavigation />

        <section className="mt-8">
          <h2 className="text-2xl font-semibold tracking-tight">
            Academic Terms
          </h2>

          <p className="mt-2 text-muted-foreground">
            Create and update academic terms.
          </p>

          <div className="mt-8 space-y-8">
            <AcademicTermForm
              title="Create Academic Term"
              submitLabel="Create Term"
              onSubmit={handleCreate}
            />

            <section className="rounded-lg border border-border bg-background p-6">
              <h3 className="text-xl font-semibold">
                Find Academic Term to Update
              </h3>

              <form
                onSubmit={handleFindTerm}
                className="mt-6 space-y-4"
              >
                <div className="space-y-2">
                  <label
                    htmlFor="lookupAcademicYear"
                    className="text-sm font-medium"
                  >
                    Academic Year
                  </label>

                  <input
                    id="lookupAcademicYear"
                    type="text"
                    value={lookupYear}
                    onChange={(event) => {
                      setLookupYear(event.target.value);
                      setLookupError('');
                      setSelectedTerm(null);
                    }}
                    placeholder="2026/2027"
                    pattern="[0-9]{4}/[0-9]{4}"
                    required
                    className="w-full rounded-md border border-border bg-background px-3 py-2"
                  />

                  <p className="text-sm text-muted-foreground">
                    Format: YYYY/YYYY, for example 2026/2027.
                  </p>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="lookupSeason"
                    className="text-sm font-medium"
                  >
                    Season
                  </label>

                  <select
                    id="lookupSeason"
                    value={lookupSeason}
                    onChange={(event) => {
                      setLookupSeason(event.target.value);
                      setLookupError('');
                      setSelectedTerm(null);
                    }}
                    className="w-full rounded-md border border-border bg-background px-3 py-2"
                  >
                    <option value="WINTER">
                      Winter
                    </option>

                    <option value="SPRING">
                      Spring
                    </option>

                    <option value="SUMMER">
                      Summer
                    </option>
                  </select>
                </div>

                <Button
                  type="submit"
                  disabled={lookupLoading}
                >
                  {lookupLoading
                    ? 'Finding...'
                    : 'Find Term'}
                </Button>
              </form>

              {lookupError && (
                <p className="mt-4 text-sm text-destructive">
                  {lookupError}
                </p>
              )}
            </section>

            {selectedTerm && (
              <AcademicTermForm
                key={selectedTerm._id}
                title="Update Academic Term"
                submitLabel="Update Term"
                onSubmit={handleUpdate}
                initialValues={{
                  academicYear:
                    selectedTerm.academicYear ?? '',

                  season:
                    selectedTerm.season ?? 'WINTER',

                  registrationStartDate:
                    toDateInputValue(
                      selectedTerm.registrationStartDate,
                    ),

                  registrationEndDate:
                    toDateInputValue(
                      selectedTerm.registrationEndDate,
                    ),

                  termStartDate:
                    toDateInputValue(
                      selectedTerm.termStartDate,
                    ),

                  termEndDate:
                    toDateInputValue(
                      selectedTerm.termEndDate,
                    ),

                  teachingStartDate:
                    toDateInputValue(
                      selectedTerm.teachingStartDate,
                    ),

                  teachingEndDate:
                    toDateInputValue(
                      selectedTerm.teachingEndDate,
                    ),

                  advisingDeadline:
                    toDateInputValue(
                      selectedTerm.advisingDeadline,
                    ),

                  wholeScheduleSwapDeadline:
                    toDateInputValue(
                      selectedTerm.wholeScheduleSwapDeadline,
                    ),
                }}
              />
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
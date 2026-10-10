import { useState } from 'react';
import { LoaderCircle, Save } from 'lucide-react';

import { Button } from '../ui/button.jsx';

const INITIAL_FORM = {
  academicYear: '',
  season: 'WINTER',
  registrationStartDate: '',
  registrationEndDate: '',
  termStartDate: '',
  termEndDate: '',
  teachingStartDate: '',
  teachingEndDate: '',
  advisingDeadline: '',
  wholeScheduleSwapDeadline: '',
};

function isValidAcademicYear(academicYear) {
  const match = /^(\d{4})\/(\d{4})$/.exec(academicYear);

  if (!match) return false;

  const startYear = Number(match[1]);
  const endYear = Number(match[2]);

  return endYear === startYear + 1;
}

export function AcademicTermForm({
  title,
  submitLabel,
  onSubmit,
  initialValues = INITIAL_FORM,
}) {
  const [formData, setFormData] = useState(initialValues);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;

    setFormData((current) => ({
      ...current,
      [name]: value,
    }));

    setError('');
    setSuccess('');
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setError('');
    setSuccess('');

    if (!isValidAcademicYear(formData.academicYear)) {
      setError(
        'Academic year must use consecutive years in YYYY/YYYY format, for example 2026/2027.',
      );
      return;
    }

    setLoading(true);

    try {
      await onSubmit(formData);

      setSuccess('Academic term saved successfully.');
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-lg border border-border bg-card p-4 sm:p-6">
      <h2 className="text-xl font-semibold">
        {title}
      </h2>

      <form
        onSubmit={handleSubmit}
        aria-busy={loading}
        className="mt-6 space-y-4"
      >
        <fieldset disabled={loading} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-sm font-semibold">Term identity</legend>
          <div className="space-y-2">
            <label
              htmlFor={`${title}-academicYear`}
              className="text-sm font-medium"
            >
              Academic Year
            </label>

            <input
              id={`${title}-academicYear`}
              name="academicYear"
              type="text"
              value={formData.academicYear}
              onChange={handleChange}
              placeholder="2026/2027"
              pattern="[0-9]{4}/[0-9]{4}"
              required
              className="w-full rounded-md border border-border bg-background px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />

            <p className="text-sm text-muted-foreground">
              Format: YYYY/YYYY, for example 2026/2027.
            </p>
          </div>

          <div className="space-y-2">
            <label
              htmlFor={`${title}-season`}
              className="text-sm font-medium"
            >
              Season
            </label>

            <select
              id={`${title}-season`}
              name="season"
              value={formData.season}
              onChange={handleChange}
              required
              className="w-full rounded-md border border-border bg-background px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="WINTER">Winter</option>
              <option value="SPRING">Spring</option>
              <option value="SUMMER">Summer</option>
            </select>
          </div>

        </fieldset>

        <fieldset disabled={loading} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-sm font-semibold">Registration dates</legend>
          <DateField
            label="Registration Start Date"
            name="registrationStartDate"
            value={formData.registrationStartDate}
            onChange={handleChange}
            prefix={title}
          />

          <DateField
            label="Registration End Date"
            name="registrationEndDate"
            value={formData.registrationEndDate}
            onChange={handleChange}
            prefix={title}
          />

        </fieldset>

        <fieldset disabled={loading} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-sm font-semibold">Term and teaching dates</legend>
          <DateField
            label="Term Start Date"
            name="termStartDate"
            value={formData.termStartDate}
            onChange={handleChange}
            prefix={title}
          />

          <DateField
            label="Term End Date"
            name="termEndDate"
            value={formData.termEndDate}
            onChange={handleChange}
            prefix={title}
          />

          <DateField
            label="Teaching Start Date"
            name="teachingStartDate"
            value={formData.teachingStartDate}
            onChange={handleChange}
            prefix={title}
          />

          <DateField
            label="Teaching End Date"
            name="teachingEndDate"
            value={formData.teachingEndDate}
            onChange={handleChange}
            prefix={title}
          />

        </fieldset>

        <fieldset disabled={loading} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-sm font-semibold">Student deadlines</legend>
          <DateField
            label="Advising Deadline"
            name="advisingDeadline"
            value={formData.advisingDeadline}
            onChange={handleChange}
            prefix={title}
          />

          <DateField
            label="Whole Schedule Swap Deadline"
            name="wholeScheduleSwapDeadline"
            value={formData.wholeScheduleSwapDeadline}
            onChange={handleChange}
            prefix={title}
          />

        </fieldset>

        <p className="text-sm text-muted-foreground">All fields are required. Dates control registration, teaching and student deadlines.</p>
        <Button type="submit" disabled={loading}>
          {loading ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Save aria-hidden="true" className="size-4" />}
          {loading ? 'Saving...' : submitLabel}
        </Button>
      </form>

      {error && (
        <p role="alert" className="mt-4 rounded-md border border-destructive p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {success && (
        <p role="status" className="mt-4 rounded-md border border-border p-3 text-sm text-foreground">
          {success}
        </p>
      )}
    </section>
  );
}

function DateField({
  label,
  name,
  value,
  onChange,
  prefix,
}) {
  return (
    <div className="space-y-2">
      <label
        htmlFor={`${prefix}-${name}`}
        className="text-sm font-medium"
      >
        {label}
      </label>

      <input
        id={`${prefix}-${name}`}
        name={name}
        type="date"
        value={value ?? ''}
        onChange={onChange}
        required
        className="w-full rounded-md border border-border bg-background px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
    </div>
  );
}

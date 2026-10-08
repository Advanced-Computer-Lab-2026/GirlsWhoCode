import { useEffect, useState } from 'react';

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

  useEffect(() => {
    setFormData(initialValues);
  }, [initialValues]);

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
    <section className="rounded-lg border border-border bg-background p-6">
      <h3 className="text-xl font-semibold">
        {title}
      </h3>

      <form
        onSubmit={handleSubmit}
        className="mt-6 space-y-4"
      >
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
            className="w-full rounded-md border border-border bg-background px-3 py-2"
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
            className="w-full rounded-md border border-border bg-background px-3 py-2"
          >
            <option value="WINTER">Winter</option>
            <option value="SPRING">Spring</option>
            <option value="SUMMER">Summer</option>
          </select>
        </div>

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

        <Button type="submit" disabled={loading}>
          {loading ? 'Saving...' : submitLabel}
        </Button>
      </form>

      {error && (
        <p className="mt-4 text-sm text-destructive">
          {error}
        </p>
      )}

      {success && (
        <p className="mt-4 text-sm text-foreground">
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
        className="w-full rounded-md border border-border bg-background px-3 py-2"
      />
    </div>
  );
}
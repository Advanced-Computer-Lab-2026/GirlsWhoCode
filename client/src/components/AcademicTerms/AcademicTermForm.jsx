import { useState } from 'react';
import { CalendarDays, LoaderCircle, Save } from 'lucide-react';
import { Button } from '../ui/button.jsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select.jsx';

const INITIAL_FORM = {
  academicYear: '', season: 'WINTER',
  registrationStartDate: '', registrationEndDate: '',
  termStartDate: '', termEndDate: '',
  teachingStartDate: '', teachingEndDate: '',
  advisingDeadline: '', wholeScheduleSwapDeadline: '',
};

const SECTIONS = [
  { title: 'Registration period', description: 'When students may register for this academic term.', fields: [
    ['Registration Start Date', 'registrationStartDate'], ['Registration End Date', 'registrationEndDate'],
  ] },
  { title: 'Term period', description: 'Official beginning and end of the academic term.', fields: [
    ['Term Start Date', 'termStartDate'], ['Term End Date', 'termEndDate'],
  ] },
  { title: 'Teaching period', description: 'Dates during which teaching takes place.', fields: [
    ['Teaching Start Date', 'teachingStartDate'], ['Teaching End Date', 'teachingEndDate'],
  ] },
  { title: 'Student deadlines', description: 'Deadlines affecting student advising and whole-schedule swaps.', fields: [
    ['Advising Deadline', 'advisingDeadline'], ['Whole Schedule Swap Deadline', 'wholeScheduleSwapDeadline'],
  ] },
];

function isValidAcademicYear(value) {
  const match = /^(\d{4})\/(\d{4})$/.exec(value);
  return Boolean(match && Number(match[2]) === Number(match[1]) + 1);
}

function DateField({ label, name, value, onChange, prefix }) {
  return (
    <div className="admin-terms-form-field">
      <label htmlFor={`${prefix}-${name}`}>{label} <span aria-hidden="true">*</span></label>
      <div className="admin-terms-date-control">
        <input id={`${prefix}-${name}`} name={name} type="date" value={value ?? ''}
          onChange={onChange} required aria-required="true" />
      </div>
    </div>
  );
}

export function AcademicTermForm({ title, submitLabel, onSubmit, onCancel, initialValues = INITIAL_FORM }) {
  const [formData, setFormData] = useState(initialValues);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const isCreating = submitLabel === 'Create Term';
  const fieldPrefix = isCreating ? 'create-term' : 'edit-term';

  function handleSeasonChange(value) {
    setFormData((previous) => ({ ...previous, season: value }));
    setError('');
    setSuccess('');
  }

  function handleChange(event) {
    const { name, value } = event.target;
    setFormData((previous) => ({ ...previous, [name]: value }));
    setError('');
    setSuccess('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSuccess('');
    if (!isValidAcademicYear(formData.academicYear)) {
      setError('Academic year must use consecutive years in YYYY/YYYY format, for example 2026/2027.');
      return;
    }
    setLoading(true);
    try {
      await onSubmit(formData);
      // The Create page navigates to the overview on success; the Edit page may remain open.
      if (!isCreating) setSuccess('Academic term saved successfully.');
    } catch (submitError) {
      setError(submitError.message || 'Unable to save academic term. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="admin-terms-form" aria-label={title}>
      <form onSubmit={handleSubmit} aria-busy={loading} className="admin-terms-form-body">
        <fieldset disabled={loading} className="admin-terms-form-section">
          <legend><CalendarDays aria-hidden="true" size={17} /> Term identity</legend>
          <div className="admin-terms-form-grid">
            <div className="admin-terms-form-field">
              <label htmlFor={`${fieldPrefix}-academicYear`}>Academic Year <span aria-hidden="true">*</span></label>
              <input id={`${fieldPrefix}-academicYear`} name="academicYear" type="text"
                value={formData.academicYear} onChange={handleChange} placeholder="2026/2027"
                pattern="[0-9]{4}/[0-9]{4}" required aria-required="true" />
              <p className="admin-terms-form-hint">Enter consecutive years, e.g. 2026/2027.</p>
            </div>
            <div className="admin-terms-form-field">
              <label htmlFor={`${fieldPrefix}-season`}>Season <span aria-hidden="true">*</span></label>
              <Select value={formData.season} onValueChange={handleSeasonChange} disabled={loading}>
                <SelectTrigger id={`${fieldPrefix}-season`} aria-label="Season" className="admin-terms-season-trigger">
                  <SelectValue placeholder="Select a season" />
                </SelectTrigger>
                <SelectContent align="start" className="admin-terms-season-menu">
                  <SelectItem value="WINTER">Winter</SelectItem>
                  <SelectItem value="SPRING">Spring</SelectItem>
                  <SelectItem value="SUMMER">Summer</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </fieldset>
        {SECTIONS.map(({ title: sectionTitle, fields }) => (
          <fieldset key={sectionTitle} disabled={loading} className="admin-terms-form-section">
            <legend><CalendarDays aria-hidden="true" size={17} /> {sectionTitle}</legend>
            <div className="admin-terms-form-grid">
              {fields.map(([label, name]) => (
                <DateField key={name} label={label} name={name} value={formData[name]}
                  onChange={handleChange} prefix={fieldPrefix} />
              ))}
            </div>
          </fieldset>
        ))}
        {error && <p role="alert" className="admin-terms-form-error">{error}</p>}
        {success && <p role="status" className="admin-terms-form-success">{success}</p>}
        <footer className="admin-terms-form-footer">
          {!isCreating && <p>Changing deadlines may affect student scheduling actions.</p>}
          <div className="admin-terms-form-actions">
            {onCancel && <Button type="button" variant="outline" onClick={onCancel} disabled={loading}>Cancel</Button>}
            <Button type="submit" disabled={loading}>
              {loading ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Save aria-hidden="true" className="size-4" />}
              {loading ? 'Saving...' : submitLabel}
            </Button>
          </div>
        </footer>
      </form>
    </section>
  );
}

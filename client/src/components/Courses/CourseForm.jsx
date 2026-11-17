import { useState } from 'react';
import { CalendarDays, Layers, Link2, LoaderCircle, Plus, Save, Trash2, BookOpen } from 'lucide-react';
import { Button } from '../ui/button.jsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select.jsx';

const EMPTY_PLACEMENT = { faculty: '', major: '', recommendedSemester: '' };
const INITIAL = { courseCode: '', name: '', creditHours: '', courseType: 'CORE', curriculumPlacements: [{ ...EMPTY_PLACEMENT }], offeringSeasons: [], prerequisites: '' };
const labelOf = (value) => value.charAt(0) + value.slice(1).toLowerCase();

function SectionTitle({ icon: Icon, children }) { return <h2 className="admin-courses-section-heading"><Icon size={18} aria-hidden="true"/>{children}</h2>; }
function Field({ id, label, required, error, children }) {
  return <div className="admin-courses-field"><label htmlFor={id}>{label}{required && <span aria-hidden="true"> *</span>}</label>{children}{error && <p id={`${id}-error`} role="alert" className="admin-courses-field-error">{error}</p>}</div>;
}

export function CourseForm({ onSubmit, submitLabel, initialValues = INITIAL, onCancel, onDelete }) {
  const [formData, setFormData] = useState(initialValues);
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [prerequisiteEntry, setPrerequisiteEntry] = useState('');
  const prerequisites = formData.prerequisites.split(',').map((s) => s.trim()).filter(Boolean);

  function changeField(field, value) { setFormData((current) => ({ ...current, [field]: value })); setError(''); setErrors((current) => ({ ...current, [field]: undefined })); }
  function changePlacement(index, field, value) {
    setFormData((current) => ({ ...current, curriculumPlacements: current.curriculumPlacements.map((p, i) => i === index ? { ...p, [field]: value } : p) }));
    setError(''); setErrors({});
  }
  function addPlacement() { setFormData((current) => ({ ...current, curriculumPlacements: [...current.curriculumPlacements, { ...EMPTY_PLACEMENT }] })); }
  function removePlacement(index) { setFormData((current) => ({ ...current, curriculumPlacements: current.curriculumPlacements.filter((_, i) => i !== index) })); }
  function toggleSeason(season) { changeField('offeringSeasons', formData.offeringSeasons.includes(season) ? formData.offeringSeasons.filter((s) => s !== season) : [...formData.offeringSeasons, season]); }
  function setPrerequisites(values) { changeField('prerequisites', values.join(', ')); }
  function addPrerequisite() {
    const codes = prerequisiteEntry.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
    setPrerequisites([...new Set([...prerequisites, ...codes])].filter((code) => code !== formData.courseCode.trim().toUpperCase()));
    setPrerequisiteEntry('');
  }
  function validate() {
    const next = {};
    if (!formData.courseCode.trim()) next.courseCode = 'Course Code is required.';
    if (!formData.name.trim()) next.name = 'Course Name is required.';
    if (formData.creditHours === '' || !Number.isFinite(Number(formData.creditHours)) || Number(formData.creditHours) < 0) next.creditHours = 'Enter valid non-negative credit hours.';
    if (!formData.offeringSeasons.length) next.offeringSeasons = 'Select at least one offering season.';
    if (!formData.curriculumPlacements.length) next.placements = 'Add at least one curriculum placement.';
    formData.curriculumPlacements.forEach((p, i) => {
      if (!p.faculty.trim()) next[`faculty-${i}`] = 'Faculty is required.';
      if (!p.major.trim()) next[`major-${i}`] = 'Major is required.';
      if (String(p.recommendedSemester).trim() && (!Number.isInteger(Number(p.recommendedSemester)) || Number(p.recommendedSemester) < 1)) next[`semester-${i}`] = 'Semester must be a positive whole number.';
    });
    setErrors(next);
    return Object.keys(next).length === 0;
  }
  async function submit(event) {
    event.preventDefault(); setError('');
    if (!validate()) return;
    const data = {
      courseCode: formData.courseCode.trim(), name: formData.name.trim(), creditHours: Number(formData.creditHours), courseType: formData.courseType,
      curriculumPlacements: formData.curriculumPlacements.map((p) => ({ faculty: p.faculty.trim(), major: p.major.trim(), ...(String(p.recommendedSemester).trim() ? { recommendedSemester: Number(p.recommendedSemester) } : {}) })),
      offeringSeasons: formData.offeringSeasons, prerequisites: [...new Set([...prerequisites, ...prerequisiteEntry.split(',').map((v) => v.trim().toUpperCase()).filter(Boolean)])],
    };
    setLoading(true);
    try { await onSubmit(data); } catch (submitError) {
      const message = submitError?.message || 'Unable to save course.';
      if (/^Prerequisite course\(s\) not found:/i.test(message)) {
        setErrors((current) => ({ ...current, prerequisites: message }));
        setError('');
      } else {
        setError(message);
      }
    }
    finally { setLoading(false); }
  }
  const inputClass = 'admin-courses-input';
  return (
    <form noValidate className="admin-courses-form" aria-busy={loading} onSubmit={submit}>
      <fieldset disabled={loading}>
        <section className="admin-courses-form-section"><SectionTitle icon={Layers}>Course identity</SectionTitle>
          <div className="admin-courses-identity-grid">
            <Field id="course-code" label="Course Code" required error={errors.courseCode}><input id="course-code" className={inputClass} value={formData.courseCode} onChange={(e) => changeField('courseCode', e.target.value)} aria-invalid={!!errors.courseCode} placeholder="e.g., CSEN401"/></Field>
            <Field id="course-name" label="Course Name" required error={errors.name}><input id="course-name" className={inputClass} value={formData.name} onChange={(e) => changeField('name', e.target.value)} aria-invalid={!!errors.name} placeholder="e.g., Algorithms and Data Structures"/></Field>
            <Field id="course-type" label="Course Type" required><Select value={formData.courseType} onValueChange={(v) => changeField('courseType', v)}><SelectTrigger id="course-type" className="admin-courses-select"><SelectValue/></SelectTrigger><SelectContent>{['CORE','ELECTIVE','HUMA'].map((type) => <SelectItem key={type} value={type}>{type}</SelectItem>)}</SelectContent></Select></Field>
            <Field id="course-credits" label="Credit Hours" required error={errors.creditHours}><input id="course-credits" className={inputClass} type="number" min="0" step="any" value={formData.creditHours} onChange={(e) => changeField('creditHours', e.target.value)} aria-invalid={!!errors.creditHours} placeholder="e.g., 3"/></Field>
          </div>
        </section>
        <section className="admin-courses-form-section"><SectionTitle icon={CalendarDays}>Offering seasons</SectionTitle>
          <div className="admin-courses-season-options">{['WINTER','SPRING','SUMMER'].map((season) => <label key={season} className="admin-courses-season-label"><input type="checkbox" checked={formData.offeringSeasons.includes(season)} onChange={() => toggleSeason(season)}/>{labelOf(season)}</label>)}</div>
          {errors.offeringSeasons && <p role="alert" className="admin-courses-field-error">{errors.offeringSeasons}</p>}
        </section>
        <section className="admin-courses-form-section"><SectionTitle icon={Link2}>Prerequisites</SectionTitle>
          <div className="admin-courses-prerequisites">
            <div className="admin-courses-prerequisite-chips">{prerequisites.map((code, index) => <span key={`${code}-${index}`} className="admin-courses-chip">{code}<button type="button" aria-label={`Remove ${code}`} onClick={() => setPrerequisites(prerequisites.filter((_, i) => i !== index))}>×</button></span>)}</div>
            <div className="admin-courses-prerequisite-add"><input className={inputClass} type="text" value={prerequisiteEntry} placeholder="Add prerequisite code (e.g., CSEN301)" aria-label="Prerequisite course code" aria-invalid={Boolean(errors.prerequisites)} aria-describedby={errors.prerequisites ? 'course-prerequisites-error' : 'course-prerequisites-hint'} onChange={(e) => { setPrerequisiteEntry(e.target.value); setErrors((current) => ({ ...current, prerequisites: undefined })); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addPrerequisite(); } }}/><Button type="button" variant="outline" onClick={addPrerequisite} disabled={!prerequisiteEntry.trim()}><Plus size={16}/> Add</Button></div>
            {errors.prerequisites && <p id="course-prerequisites-error" role="alert" className="admin-courses-field-error">{errors.prerequisites}</p>}
            <p id="course-prerequisites-hint" className="admin-courses-hint">Optional. Enter an existing course code, then select Add. Multiple codes can be comma-separated.</p>
          </div>
        </section>
        <section className="admin-courses-form-section"><SectionTitle icon={BookOpen}>Curriculum placements</SectionTitle>
          <div className="admin-courses-placements">
            {formData.curriculumPlacements.map((p, index) => <div className="admin-courses-placement-row" key={index}>
              <Field id={`faculty-${index}`} label="Faculty" required error={errors[`faculty-${index}`]}><input id={`faculty-${index}`} className={inputClass} value={p.faculty} onChange={(e) => changePlacement(index,'faculty',e.target.value)} placeholder="e.g., Engineering" aria-invalid={!!errors[`faculty-${index}`]}/></Field>
              <Field id={`major-${index}`} label="Major" required error={errors[`major-${index}`]}><input id={`major-${index}`} className={inputClass} value={p.major} onChange={(e) => changePlacement(index,'major',e.target.value)} placeholder="e.g., CS" aria-invalid={!!errors[`major-${index}`]}/></Field>
              <Field id={`semester-${index}`} label="Recommended Semester (optional)" error={errors[`semester-${index}`]}><input id={`semester-${index}`} className={inputClass} type="number" min="1" step="1" value={p.recommendedSemester} onChange={(e) => changePlacement(index,'recommendedSemester',e.target.value)} placeholder="e.g., 4" aria-invalid={!!errors[`semester-${index}`]}/></Field>
              <button className="admin-courses-remove-placement" type="button" aria-label={`Remove placement ${index + 1}`} disabled={formData.curriculumPlacements.length === 1} onClick={() => removePlacement(index)}><Trash2 size={17}/></button>
            </div>)}
          </div>
          {errors.placements && <p role="alert" className="admin-courses-field-error">{errors.placements}</p>}
          <Button type="button" variant="outline" className="admin-courses-add-placement" onClick={addPlacement}><Plus size={16}/> Add placement</Button>
        </section>
      </fieldset>
      {error && <p role="alert" className="admin-courses-inline-error">{error}</p>}
      <div className="admin-courses-form-footer">
        {onDelete && <Button type="button" variant="outline" className="admin-courses-delete-button" onClick={onDelete}><Trash2 size={16}/> Delete Course</Button>}
        <div className="admin-courses-form-footer-actions"><Button type="button" variant="outline" onClick={onCancel} disabled={loading}>Cancel</Button><Button type="submit" className={submitLabel === 'Create Course' ? 'admin-courses-orange-button' : 'admin-courses-save-button'} disabled={loading}>{loading ? <LoaderCircle size={16} className="animate-spin"/> : <Save size={16}/>} {loading ? 'Saving…' : submitLabel}</Button></div>
      </div>
    </form>
  );
}

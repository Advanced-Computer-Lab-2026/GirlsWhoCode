import { Plus } from 'lucide-react';

const coverageStyles = {
  core: { label: 'Core course mapped', className: 'bg-[#ebf3e8] text-[#294526]' },
  elective: { label: 'Elective only', className: 'bg-[#e7f1ef] text-[#254541]' },
  other: { label: 'Other course mapped', className: 'bg-[#f5ebd9] text-[#543b2e]' },
  missing: { label: 'No course mapped', className: 'bg-[#fdf3d9] text-[#593a0c]' },
  unavailable: { label: 'Skill unavailable', className: 'bg-[#fae9e7] text-[#6e2421]' },
};

export function PathwayCoverage({
  faculties, faculty, onFacultyChange, pathways, pathwayId, onPathwayChange,
  competencies, allCompetencies, mappings, loading, onMapSkill,
}) {
  const pathway = pathways.find((item) => item.id === pathwayId) ?? pathways[0];
  const activeKeys = new Set(competencies.map(({ key }) => key));
  const labels = new Map(allCompetencies.map(({ key, label }) => [key, label]));
  const coursesBySkill = new Map();
  for (const { competencyKey, competencyRetired, course } of mappings) {
    if (!course || competencyRetired || !activeKeys.has(competencyKey)) continue;
    if (faculty !== 'ALL' && !course.faculties?.includes(faculty)) continue;
    const courses = coursesBySkill.get(competencyKey) ?? [];
    courses.push(course);
    coursesBySkill.set(competencyKey, courses);
  }

  const skills = [...new Set(pathway?.competencyKeys ?? [])].map((key) => {
    const courses = (coursesBySkill.get(key) ?? []).sort((a, b) => a.courseCode.localeCompare(b.courseCode));
    let status = 'unavailable';
    if (activeKeys.has(key)) {
      if (!courses.length) status = 'missing';
      else if (courses.some(({ courseType }) => courseType === 'CORE')) status = 'core';
      else if (courses.every(({ courseType }) => courseType === 'ELECTIVE')) status = 'elective';
      else status = 'other';
    }
    return { key, label: labels.get(key) ?? key.replaceAll('_', ' '), courses, status };
  });
  const mappedCount = skills.filter(({ courses }) => courses.length > 0).length;

  return (
    <section className="space-y-4" aria-label="Pathway coverage review">
      <div className="border-b-2 border-[#d6c2a5] pb-3.5">
        <h2 className="text-lg font-bold text-[#322118]">Pathway Coverage</h2>
        <p className="mt-1 text-sm text-[#543b2e]">
          Review how the course catalogue supports each pathway skill. A skill with no mapping may still be taught in your faculty.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="gfs-field-label">
          Published pathway
          <select
            className="mt-1 w-full px-3 py-2 text-sm font-normal"
            value={pathway?.id ?? ''}
            onChange={(event) => onPathwayChange(event.target.value)}
            disabled={!pathways.length}
          >
            {!pathway && <option value="">No published pathways</option>}
            {pathways.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </label>
        <label className="gfs-field-label">
          Faculty
          <select
            className="mt-1 w-full px-3 py-2 text-sm font-normal"
            value={faculty}
            onChange={(event) => onFacultyChange(event.target.value)}
          >
            {faculties.map((item) => <option key={item} value={item}>{item === 'ALL' ? 'All faculties' : item}</option>)}
          </select>
        </label>
      </div>
      {loading ? (
        <p role="status" className="text-sm text-[#543b2e]">Loading pathway coverage…</p>
      ) : !pathway || !skills.length ? (
        <p className="gfs-inner-card p-4 text-sm text-[#543b2e]">
          {pathway ? 'This pathway has no skills listed yet.' : 'Publish a pathway with skills to review its course coverage.'}
        </p>
      ) : (
        <>
          <p role="status" className="text-sm font-semibold text-[#543b2e]">{mappedCount} of {skills.length} skills have a course mapping</p>
          <ul className="space-y-2">
            {skills.map(({ key, label, courses, status }) => (
              <li key={key} className="gfs-inner-card flex flex-wrap items-start justify-between gap-3 p-3 sm:p-4">
                <div className="min-w-0">
                  <h3 className="break-words text-sm font-bold text-[#322118]">{label}</h3>
                  {courses.length > 0 && (
                    <ul className="mt-1 space-y-0.5 text-sm text-[#543b2e]">
                      {courses.map((course) => <li key={course.id}>{course.courseCode} — {course.name}</li>)}
                    </ul>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-2 py-1 text-xs font-semibold ${coverageStyles[status].className}`}>{coverageStyles[status].label}</span>
                  {status === 'missing' && (
                    <button
                      type="button"
                      className="gfs-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                      aria-label={`Map a course to ${label}`}
                      onClick={() => onMapSkill(key, faculty)}
                    >
                      <Plus size={13} aria-hidden="true" /> Map Course
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

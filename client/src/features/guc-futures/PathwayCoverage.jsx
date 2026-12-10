import { useState } from 'react';
import { ChevronDown, ChevronRight, Plus } from 'lucide-react';

const coverageStyles = {
  core:        { label: 'Core mapped',   dot: 'bg-[#5d7357]',  pill: 'border-[#55704e] bg-[#ebf3e8] text-[#294526]' },
  elective:    { label: 'Elective only', dot: 'bg-[#4e7a74]',  pill: 'border-[#3d6460] bg-[#e7f1ef] text-[#254541]' },
  other:       { label: 'Other mapped',  dot: 'bg-[#c96436]',  pill: 'border-[#a85530] bg-[#fdf0e6] text-[#6d3318]' },
  missing:     { label: 'No mapping',    dot: 'bg-[#c9a234]',  pill: 'border-[#a88620] bg-[#fdf3d9] text-[#593a0c]' },
  unavailable: { label: 'Unavailable',   dot: 'bg-[#b35450]',  pill: 'border-[#9b3d3a] bg-[#fae9e7] text-[#6e2421]' },
};

function SkillRow({ skillKey, label, courses, status, onMapSkill, faculty }) {
  const [open, setOpen] = useState(false);
  const style = coverageStyles[status];
  const hasCourses = courses.length > 0;

  return (
    <li className={`border-2 border-[#d6c2a5] border-l-4 bg-[#fffdf7] ${style.dot.replace('bg-', 'border-l-')}`}>
      {/* Clickable header row */}
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        onClick={() => hasCourses && setOpen((v) => !v)}
        aria-expanded={hasCourses ? open : undefined}
        style={{ cursor: hasCourses ? 'pointer' : 'default' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          {hasCourses ? (
            open
              ? <ChevronDown size={14} className="shrink-0 text-[#8b5e43]" />
              : <ChevronRight size={14} className="shrink-0 text-[#8b5e43]" />
          ) : (
            <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${style.dot}`} />
          )}
          <span className="text-sm font-bold text-[#322118]">{label}</span>
          {hasCourses && (
            <span className="text-xs text-[#8b5e43]">({courses.length})</span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className={`border px-2 py-0.5 text-[11px] font-bold ${style.pill}`}>
            {style.label}
          </span>
          {status === 'missing' && (
            <button
              type="button"
              className="gfs-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-xs"
              aria-label={`Map a course to ${label}`}
              onClick={(e) => { e.stopPropagation(); onMapSkill(skillKey, faculty); }}
            >
              <Plus size={12} aria-hidden="true" /> Map
            </button>
          )}
        </div>
      </button>

      {/* Expandable course list */}
      {open && hasCourses && (
        <ul className="border-t border-[#e5d5bc] bg-[#faf5ed] px-4 py-2.5 grid grid-cols-2 gap-x-6 gap-y-0.5 sm:grid-cols-3 lg:grid-cols-4 text-xs text-[#543b2e]">
          {courses.map((course) => (
            <li key={course.id} className="flex items-baseline gap-1 py-0.5 min-w-0">
              <span className="shrink-0 font-mono font-semibold text-[#322118]">{course.courseCode}</span>
              <span className="text-[#6b4c3b]">—</span>
              <span className="truncate">{course.name}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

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
    <section className="space-y-5" aria-label="Pathway coverage review">

      {/* Filters */}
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
          {/* Summary + legend */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <p role="status" className="text-sm font-bold text-[#322118]">
              {mappedCount} of {skills.length} skills mapped
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {Object.entries(coverageStyles).map(([key, style]) => (
                <span key={key} className="flex items-center gap-1 text-[11px] font-semibold text-[#543b2e]">
                  <span className={`inline-block h-2 w-2 rounded-full ${style.dot}`} />
                  {style.label}
                </span>
              ))}
            </div>
            <p className="text-[11px] text-[#8b5e43]">Click a row to expand courses</p>
          </div>

          {/* Collapsible skill rows */}
          <ul className="space-y-1.5">
            {skills.map(({ key, label, courses, status }) => (
              <SkillRow
                key={key}
                skillKey={key}
                label={label}
                courses={courses}
                status={status}
                faculty={faculty}
                onMapSkill={onMapSkill}
              />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

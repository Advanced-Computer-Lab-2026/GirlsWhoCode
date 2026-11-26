function uniqueOptions(values, numeric = false) {
  const normalized = values.filter(value => value != null && String(value).trim() !== '')
    .map(value => String(value).trim());
  return [...new Set(normalized)]
    .filter(value => !numeric || (/^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value))))
    .sort(numeric ? (a, b) => Number(a) - Number(b) : (a, b) => a.localeCompare(b));
}

export function majorDisplayLabel(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  if (/^[a-z]{1,4}$/i.test(text)) return text.toUpperCase();
  return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
}

function uniqueMajors(values, selected) {
  const groups = new Map();
  for (const value of uniqueOptions(values)) {
    const key = value.toLowerCase();
    const previous = groups.get(key);
    if (!previous || value === majorDisplayLabel(value)) groups.set(key, value);
  }
  // Preserve the exact stored value for an existing selection (including recovery).
  if (String(selected ?? '').trim()) groups.set(String(selected).trim().toLowerCase(), selected);
  return [...groups.values()].sort((a, b) => majorDisplayLabel(a).localeCompare(majorDisplayLabel(b)));
}

export function templateFieldOptions(directory, offerings, templates, form) {
  const cohorts = offerings.flatMap(offering => offering.eligibleGroups ?? []);
  return {
    majors: uniqueMajors([
      ...(directory.majors ?? []).map(option => option.value),
      ...cohorts.map(cohort => cohort.major), ...templates.map(template => template.major), form.major,
    ], form.major),
    semesters: uniqueOptions([
      ...(directory.semesters ?? []).map(option => option.value),
      ...cohorts.map(cohort => cohort.semester), ...templates.map(template => template.semester), form.semester,
    ], true),
    groups: uniqueOptions([
      ...offerings.flatMap(offering => (offering.slots ?? []).map(slot => slot.groupNumber)),
      ...templates.map(template => template.studyGroupNumber), form.studyGroupNumber,
    ], true),
  };
}

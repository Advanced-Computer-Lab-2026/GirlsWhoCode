/** Validate the read-only term-list contract before presenting an empty state. */
export function validateAcademicTermList(payload) {
  if (!Array.isArray(payload)) {
    throw new Error('Academic-term response was not a list.');
  }
  const usable = payload.every(term =>
    term && typeof term === 'object' && !Array.isArray(term) &&
    typeof term._id === 'string' && term._id.trim() !== '' &&
    typeof term.academicYear === 'string' && term.academicYear.trim() !== '' &&
    typeof term.season === 'string' && term.season.trim() !== ''
  );
  if (!usable) {
    throw new Error('Academic-term response contains invalid records.');
  }
  return payload;
}

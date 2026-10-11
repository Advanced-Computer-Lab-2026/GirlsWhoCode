export function selectActiveAcademicTerm(terms, today = new Date()) {
  const todayKey = today.toISOString().slice(0, 10);

  return terms.find((term) => {
    const start = String(term.termStartDate ?? "").slice(0, 10);
    const end = String(term.termEndDate ?? "").slice(0, 10);

    return start <= todayKey && todayKey <= end;
  }) ?? null;
}
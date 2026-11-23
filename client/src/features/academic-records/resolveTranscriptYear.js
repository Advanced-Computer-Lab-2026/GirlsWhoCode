/** Preserve explicit selections; default student transcripts to their latest attended academic year. */
export function resolveTranscriptYear(requestedYear, availableYears, useLatestByDefault = false) {
    if (requestedYear) return requestedYear;
    if (!useLatestByDefault || !Array.isArray(availableYears) || availableYears.length === 0) return '';

    return [...availableYears].sort((a, b) => {
        const firstYearA = Number.parseInt(String(a).slice(0, 4), 10);
        const firstYearB = Number.parseInt(String(b).slice(0, 4), 10);
        return (Number.isFinite(firstYearA) ? firstYearA : 0) -
            (Number.isFinite(firstYearB) ? firstYearB : 0);
    }).at(-1) || '';
}

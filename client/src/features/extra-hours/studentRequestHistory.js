import { studentTerm } from './studentPresentation.js';

export const requestHistoryFields = [
  ['term', 'Academic term', 'All academic terms'],
  ['requestStatus', 'Request status', 'All request statuses'],
  ['coordinatorDecision', 'Coordinator decision', 'All decisions'],
  ['settlementStatus', 'Payment status', 'All payment statuses'],
];
export const requestHistorySortOptions = [
  { value: 'date-desc', label: 'Newest first' },
  { value: 'date-asc', label: 'Oldest first' },
  { value: 'amount-desc', label: 'Amount: high to low' },
  { value: 'amount-asc', label: 'Amount: low to high' },
];
const label = value => value.toLowerCase().replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
export function requestHistoryOptions(items) {
  return Object.fromEntries(requestHistoryFields.map(([key]) => [key,
    [...new Set(items.map(item => item[key]).filter(Boolean))].map(value => ({ value, label: key === 'term' ? studentTerm(value) : label(value) }))
      .sort((a,b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
  ]));
}
export function selectRequestHistory(items, search, filters, sort) {
  const query = search.trim().toLowerCase();
  const matches = items.filter(item => {
    const searchable = [item.requestId, item.term, studentTerm(item.term), ...(item.courses ?? []).flatMap(course => [course.code, course.name])].filter(Boolean).join(' ').toLowerCase();
    return (!query || searchable.includes(query)) && requestHistoryFields.every(([key]) => !filters[key] || item[key] === filters[key]);
  });
  const date = item => { const value = Date.parse(item.submittedAt); return Number.isFinite(value) ? value : 0; };
  const newest = (a,b) => date(b)-date(a) || String(b.requestId).localeCompare(String(a.requestId));
  return matches.sort((a,b) => {
    if (sort === 'date-asc') return date(a)-date(b) || String(a.requestId).localeCompare(String(b.requestId));
    if (sort === 'amount-asc' || sort === 'amount-desc') {
      const av = Number.isFinite(a.approvedAmount) ? a.approvedAmount : null;
      const bv = Number.isFinite(b.approvedAmount) ? b.approvedAmount : null;
      if (av === null || bv === null) return av === bv ? newest(a,b) : av === null ? 1 : -1;
      return (sort === 'amount-asc' ? av-bv : bv-av) || newest(a,b);
    }
    return newest(a,b);
  });
}

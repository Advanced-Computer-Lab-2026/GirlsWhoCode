/*
 * Student-only read filters for Req 97. This module has no database imports so
 * the privacy boundary and query semantics can be tested independently.
 */
const OBJECT_ID = /^[0-9a-f]{24}$/i;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function badQuery(code, message) {
  const error = new Error(message);
  error.status = 400;
  error.code = code;
  return error;
}

function checkDay(value, label, code) {
  if (!value) return;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!ISO_DAY.test(value) || !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value) {
    throw badQuery(code, `${label} must be a valid date (YYYY-MM-DD).`);
  }
}

export function buildStudentFinancialHistoryFilter({
  currentStudentId,
  search = '',
  recordType = '',
  status = '',
  settlementOption = '',
  fromDate = '',
  toDate = '',
  requestIdsForTerm = null,
}) {
  // Identity must ALWAYS come from the authenticated user, never query params.
  if (!currentStudentId) {
    throw badQuery('STUDENT_CONTEXT_REQUIRED', 'Student context is required.');
  }
  const filter = { studentId: currentStudentId };
  const termIds = requestIdsForTerm;
  if (termIds !== null) {
    filter.extraHoursRequestId = { $in: termIds };
  }

  const query = search.trim();
  if (query) {
    const contains = {
      $regex: query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
      $options: 'i',
    };
    filter.$or = [
      { transactionReference: contains },
      { deferredChargeReference: contains },
      { installmentReference: contains },
    ];
    if (OBJECT_ID.test(query)) {
      filter.$or.push({ extraHoursRequestId: query });
    }
  }

  if (recordType) filter.recordType = recordType;
  if (status) filter.status = status;
  if (settlementOption) filter.settlementOption = settlementOption;

  checkDay(fromDate, 'From date', 'INVALID_FROM_DATE');
  checkDay(toDate, 'To date', 'INVALID_TO_DATE');
  if (fromDate && toDate && fromDate > toDate) {
    throw badQuery('INVALID_DATE_RANGE', 'From date cannot be after to date.');
  }
  if (fromDate || toDate) {
    const cairoDay = {
      $dateToString: { date: '$occurredAt', format: '%Y-%m-%d', timezone: 'Africa/Cairo' },
    };
    filter.$expr = { $and: [
      ...(fromDate ? [{ $gte: [cairoDay, fromDate] }] : []),
      ...(toDate ? [{ $lte: [cairoDay, toDate] }] : []),
    ] };
  }

  return filter;
}

export function studentFinancialHistorySort(sortBy = 'date', sortOrder = 'desc') {
  if (!['date', 'amount'].includes(sortBy) || !['asc', 'desc'].includes(sortOrder)) {
    throw badQuery('INVALID_SORT', 'Unsupported financial history sort order.');
  }
  const direction = sortOrder === 'asc' ? 1 : -1;
  return sortBy === 'amount'
    ? { amount: direction, occurredAt: -1, _id: -1 }
    : { occurredAt: direction, _id: direction };
}

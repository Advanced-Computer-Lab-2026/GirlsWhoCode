export const directoryDefaults = {
  search: '', sort: 'student-number', studentType: '', advisorId: '', major: '',
  currentSemester: '', academicStanding: '', workflowStatus: '', blockingStep: '',
  accountStatus: '', page: 1, pageSize: 20,
};

export function readDirectoryCriteria(params) {
  const result = { ...directoryDefaults };
  for (const key of Object.keys(result)) {
    if (params.has(key)) result[key] = params.get(key);
  }
  result.page = Math.min(positiveInteger(result.page, 1), 1000000);
  result.pageSize = Math.min(positiveInteger(result.pageSize, 20), 100);
  if (!['student-number', 'name-asc', 'name-desc'].includes(result.sort)) result.sort = 'student-number';
  result.search = result.search.slice(0, 200);
  return result;
}

function positiveInteger(value, fallback) {
  return /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0
    ? Number(value) : fallback;
}

export function directoryParams(criteria) {
  return new URLSearchParams(Object.entries(criteria).filter(([key, value]) =>
    key in directoryDefaults && value !== '' && String(value) !== String(directoryDefaults[key])
  ));
}

// Only local Group 1 destinations are accepted; never use arbitrary return URLs.
export function safeDirectoryReturn(value) {
  if (!value) return '/coordinator/students';
  try {
    const url = new URL(value, 'https://portal.invalid');
    if (url.origin !== 'https://portal.invalid' || !['/coordinator/students', '/coordinator/pending-work', '/coordinator/home'].includes(url.pathname)) return '/coordinator/students';
    return `${url.pathname}${url.search}`;
  } catch { return '/coordinator/students'; }
}

export function studentProfilePath(id, returnTo = '/coordinator/students') {
  const query = new URLSearchParams({ returnTo: safeDirectoryReturn(returnTo) });
  return `/coordinator/students/${encodeURIComponent(id)}?${query}`;
}

export function requestDestination(request, studentId) {
  const id = encodeURIComponent(request.id);
  switch (request.requestType) {
    case 'extra_hours': return { to: `/coordinator/extra-hours/${id}`, label: 'Open extra-hours request' };
    case 'slot_change': return { to: `/coordinator/slot-change-requests?requestId=${id}`, label: 'Open slot-change requests' };
    case 'mandatory_course_removal': return { to: '/coordinator/mandatory-course-removals', label: 'Open removal requests' };
    case 'exit_exam': return { to: '/coordinator/exit-exams', label: 'Open exit-exam requests' };
    case 'group_swap': return { to: `/coordinator/students/${encodeURIComponent(studentId)}/schedule`, label: 'View student schedule' };
    default: return null;
  }
}

// Context is explicit in the destination URL, never remembered across unrelated
// sidebar visits. Invalid input means no contextual link, not a directory fallback.
export function safePendingWorkReturn(value) {
  if (typeof value !== 'string' || !['/coordinator/pending-work','/coordinator/students','/coordinator/home'].includes(value.split(/[?#]/)[0]) || [...value].some(char => char === '\\' || char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127) || /%(?![a-f\d]{2})/i.test(value)) return null;
  try {
    const url = new URL(value, 'https://portal.invalid');
    return url.origin === 'https://portal.invalid' && ['/coordinator/pending-work','/coordinator/students','/coordinator/home'].includes(url.pathname)
      ? `${url.pathname}${url.search}${url.hash}` : null;
  } catch { return null; }
}

export function withPendingWorkReturn(destination, origin) {
  const returnTo = safePendingWorkReturn(origin);
  if (!returnTo) return destination;
  const url = new URL(destination, 'https://portal.invalid');
  if (url.origin !== 'https://portal.invalid' || !destination.startsWith('/') || destination.startsWith('//')) return destination;
  url.searchParams.set('pendingWorkReturnTo', returnTo);
  return `${url.pathname}${url.search}${url.hash}`;
}

export function pendingRequestPath(request, studentId, origin) {
  const destination = requestDestination(request, studentId);
  if (!destination) return null;
  if (request.requestType !== 'group_swap') return withPendingWorkReturn(destination.to, origin);
  const returnTo = safePendingWorkReturn(origin);
  return returnTo ? withPendingWorkReturn(`${destination.to}?${new URLSearchParams({ returnTo })}`, returnTo) : destination.to;
}

import { useEffect, useState } from 'react';
import { Button } from '../components/ui/button.jsx';
import { RequestHeader } from '../features/extra-hours/ExtraHoursUI.jsx';
import { StudentExtraHoursCards } from '../features/extra-hours/StudentExtraHoursCards.jsx';
import { getStudentExtraHours } from '../api/studentExtraHours.js';
import '../features/extra-hours/extra-hours.css';
import '../features/extra-hours/student-extra-hours.css';

export const ExtraHoursRequestList = StudentExtraHoursCards;

export default function StudentExtraHoursPage() {
  const [page, setPage] = useState(1), [attempt, setAttempt] = useState(0), [result, setResult] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    getStudentExtraHours({ page, signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setResult({ page, attempt, data });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ page, attempt, error: error.response?.data?.error?.message || 'Unable to load your extra-hours requests. Try refreshing.' });
    });
    return () => controller.abort();
  }, [page, attempt]);
  const loading = result?.page !== page || result?.attempt !== attempt;
  const data = !loading && !result.error ? result.data : null;
  return <section className="extra-hours eh-student space-y-4" aria-busy={loading}>
    <RequestHeader eyebrow="Academic Scheduling / Extra Hours" title="My Extra-Hours Requests" subtitle="Track your extra-hours requests, review decisions, and manage available payment options." action={<Button type="button" variant="outline" disabled={loading} onClick={() => setAttempt(value => value + 1)}>{loading ? 'Refreshing…' : 'Refresh requests'}</Button>} />
    {loading ? <div className="eh-student-loading" role="status">Loading your extra-hours requests…</div> : result.error ? <div role="alert" className="eh-student-error"><p>{result.error}</p><Button variant="outline" onClick={() => setAttempt(value => value + 1)}>Try again</Button></div> : <ExtraHoursRequestList items={data.items} />}
    {data && <nav aria-label="Extra-hours pages" className="eh-pagination">
      <span>{data.total} requests · Page {page} of {Math.max(1, Math.ceil(data.total / data.pageSize))}</span>
      <div className="flex gap-2"><Button type="button" variant="outline" disabled={page === 1} onClick={() => setPage(value => value - 1)}>Previous</Button>
      <Button type="button" variant="outline" disabled={page * data.pageSize >= data.total} onClick={() => setPage(value => value + 1)}>Next</Button></div>
    </nav>}
  </section>;
}

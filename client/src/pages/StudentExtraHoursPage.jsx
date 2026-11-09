import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getStudentExtraHours } from '../api/studentExtraHours.js';

const label = value => typeof value === 'string' ? value.replaceAll('_', ' ') : 'Unavailable';
export function ExtraHoursRequestList({ items }) {
  return items.length === 0 ? <p>No extra-hours requests were found for your account. Requests must be created through the existing Advisor workflow and approved by the Coordinator before payment selection is available.</p>
    : <ul className="space-y-4">{items.map(item => <li key={item.requestId} className="rounded-xl border bg-card p-5 space-y-3">
      <h2 className="font-semibold">Extra-hours request {item.requestId}</h2>
      <dl className="grid gap-2 sm:grid-cols-2">
        <div><dt>Academic term</dt><dd>{item.term || 'Unavailable'}</dd></div>
        <div><dt>Requested hours</dt><dd>{item.requestedHours}</dd></div>
        <div><dt>Request status</dt><dd>{label(item.requestStatus)}</dd></div>
        <div><dt>Coordinator decision</dt><dd>{label(item.coordinatorDecision)}</dd></div>
        <div><dt>Settlement status</dt><dd>{label(item.settlementStatus)}</dd></div>
        <div><dt>Payment timing</dt><dd>{item.paymentChoice === 'PAY_LATER' ? 'Pay Later' : item.paymentChoice === 'PAY_NOW' ? 'Pay Now' : 'Not confirmed'}</dd></div>
        <div><dt>Approved cost</dt><dd>{Number.isFinite(item.approvedAmount) && item.approvedAmount > 0
          ? new Intl.NumberFormat('en-EG', { style: 'currency', currency: 'EGP', maximumFractionDigits: 20 }).format(item.approvedAmount) : 'Unavailable / not approved'}</dd></div>
      </dl>
      <ul>{item.courses?.map((course, index) => <li key={index}>{course.code || 'Course unavailable'}{course.name && ` — ${course.name}`} ({course.requestedHours} hours)</li>)}</ul>
      <p>{item.explanation}</p>
      <div className="flex flex-wrap gap-4">
        {item.coordinatorDecision === 'APPROVED' && <Link className="underline" to={`/student/extra-hours/${encodeURIComponent(item.requestId)}`}>View approved request details</Link>}
        {item.choiceAvailable && <Link className="underline" to={`/student/extra-hours/${encodeURIComponent(item.requestId)}/payment-choice`}>{item.choiceConfirmed ? 'View confirmed payment timing' : 'Choose Pay Now / Pay Later'}</Link>}
        {item.deferralReviewAvailable && <Link className="underline" to={`/student/extra-hours/${encodeURIComponent(item.requestId)}/deferred-payment`}>Review Pay Later installment</Link>}
        {['PAID', 'DEFERRED_TO_NEXT_INSTALLMENT'].includes(item.settlementStatus) && <Link className="underline" to={`/student/extra-hours/${encodeURIComponent(item.requestId)}/confirmation`}>View or download settlement confirmation</Link>}
      </div>
    </li>)}</ul>;
}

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
  return <section className="mx-auto max-w-4xl space-y-5">
    <h1 className="text-2xl font-bold">My Extra Hours</h1>
    <p>Review your own requests, approval decisions and payment timing. Payment links do not approve a request, charge money, or enable financial submission.</p>
    <button type="button" className="underline" disabled={loading} onClick={() => setAttempt(value => value + 1)}>Refresh extra-hours requests</button>
    {loading ? <p role="status">Loading your extra-hours requests...</p> : result.error ? <p role="alert">{result.error}</p> : <ExtraHoursRequestList items={data.items} />}
    {data && <nav aria-label="Extra-hours pages" className="flex gap-4">
      <button type="button" disabled={page === 1} onClick={() => setPage(value => value - 1)}>Previous</button>
      <span>Page {page}</span>
      <button type="button" disabled={page * data.pageSize >= data.total} onClick={() => setPage(value => value + 1)}>Next</button>
    </nav>}
  </section>;
}

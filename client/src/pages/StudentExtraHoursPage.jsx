
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/button.jsx';
import { StudentExtraHoursTable } from '../features/extra-hours/StudentExtraHoursTable.jsx';
import { TableSkeleton } from '../components/shared/ApprovedSkeletons.jsx';
import { StudentExtraHoursSidePanel } from '../features/extra-hours/StudentExtraHoursSidePanel.jsx';
import { getStudentExtraHours } from '../api/studentExtraHours.js';
import '../features/extra-hours/student-extra-hours-ledger.css';

export const ExtraHoursRequestList = StudentExtraHoursTable;

export default function StudentExtraHoursPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [returningPaymentId, setReturningPaymentId] = useState(null);
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);

  // Stripe returns here rather than to the old standalone Pay Now route.
  // The request ID is only navigation state; the payment service verifies ownership and settlement.
  useEffect(() => {
    const id = searchParams.get('paymentReturn');
    if (!id) return;
    const next = new URLSearchParams(searchParams);
    next.delete('paymentReturn');
    setSearchParams(next, { replace: true });
    if (!/^[a-f\d]{24}$/i.test(id)) return;
    setReturningPaymentId(id);
    setSelectedId(id);
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const controller = new AbortController();
    getStudentExtraHours({ page, signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setResult({ page, attempt, data });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({
        page, attempt,
        error: error.response?.data?.error?.message || 'Unable to load your Extra Hours requests. Please try again.',
      });
    });
    return () => controller.abort();
  }, [page, attempt]);

  // Keep the previous page visible during a payment-triggered revalidation.
  // Only show a skeleton when the selected page has no data yet.
  const loading = result?.page !== page;
  const data = !loading && !result.error ? result.data : null;

  function handleRequestUpdated(update) {
    // The backend has confirmed settlement: reflect that result immediately.
    // Refetch afterwards, since the server remains authoritative.
    if (update?.requestId && update?.settlementStatus) {
      setResult(previous => previous?.data?.items ? {
        ...previous,
        data: {
          ...previous.data,
          items: previous.data.items.map(item => item.requestId === update.requestId
            ? { ...item, settlementStatus: update.settlementStatus.toUpperCase() }
            : item),
        },
      } : previous);
    }
    setAttempt(value => value + 1);
  }

  // Returning to an already-mounted page must not leave old financial statuses visible.
  useEffect(() => {
    const refresh = () => setAttempt(value => value + 1);
    const onVisibility = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return <section className="eh-student-workspace" aria-busy={loading}>
    <header className="eh-student-workspace-header">
      <p className="eh-student-workspace-eyebrow">Academic scheduling / Extra Hours</p>
      <h1>Extra Hours</h1>
      <p>Review your requests, Coordinator decisions, and available payment options.</p>
    </header>

    <div className="eh-student-list-workspace">
        <div className="eh-student-workspace-heading">
          <h2>My requests</h2>
          {data && <span aria-live="polite">{data.total} {data.total === 1 ? 'request' : 'requests'}</span>}
        </div>

        {loading ? <TableSkeleton loadingLabel="Loading your Extra Hours requests" columns={["Request / courses", "Submitted (Cairo)", "Approved total", "Current status"]} rows={3} showPagination={false} />
          : result.error ? <div role="alert" className="eh-student-workspace-feedback">
              <p>{result.error}</p>
              <Button type="button" variant="outline" onClick={() => setAttempt(value => value + 1)}>Try again</Button>
            </div>
          : <StudentExtraHoursTable items={data.items} onOpenDetails={setSelectedId} selectedId={selectedId} />}

        {data && data.total > 0 && <nav className="eh-student-workspace-pagination" aria-label="Extra Hours pages">
          <span>Page {page} of {pages} · {data.total} total</span>
          <div className="eh-student-workspace-pagination-actions">
            <Button type="button" variant="outline" disabled={page === 1} onClick={() => { setSelectedId(null); setPage(value => value - 1); }}>Previous</Button>
            <Button type="button" variant="outline" disabled={page >= pages} onClick={() => { setSelectedId(null); setPage(value => value + 1); }}>Next</Button>
          </div>
        </nav>}
    </div>
    <StudentExtraHoursSidePanel requestId={selectedId}
      initialPaymentStep={selectedId === returningPaymentId ? 'wallet' : 'details'}
      onClose={() => { setSelectedId(null); setReturningPaymentId(null); }}
      onRequestUpdated={handleRequestUpdated} />
  </section>;
}

import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getExtraHoursConfirmation, downloadExtraHoursConfirmation } from '../api/extraHoursConfirmations.js';
import PaymentConfirmationPanel from '../features/extra-hours-payment/PaymentConfirmationPanel.jsx';

export default function ExtraHoursConfirmationPage() {
  const { requestId } = useParams();
  return <ConfirmationReview key={requestId} requestId={requestId} />;
}

export function ConfirmationReview({ requestId }) {
  const [attempt, setAttempt] = useState(0), [result, setResult] = useState(null);
  const [downloading, setDownloading] = useState(false), [downloadError, setDownloadError] = useState('');
  const pending = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    const operation = new AbortController();
    getExtraHoursConfirmation(requestId, { signal: operation.signal }).then(data => {
      if (!operation.signal.aborted) setResult({ attempt, data });
    }).catch(() => { if (!operation.signal.aborted) setResult({ attempt, error: true }); });
    return () => operation.abort();
  }, [requestId, attempt]);
  const loading = result?.attempt !== attempt;
  async function download() {
    if (pending.current || loading || result?.data?.downloadAvailable !== true) return;
    const operation = new AbortController(); pending.current = operation;
    setDownloading(true); setDownloadError('');
    try {
      const blob = await downloadExtraHoursConfirmation(requestId, { signal: operation.signal });
      if (operation.signal.aborted) return;
      const url = URL.createObjectURL(blob), anchor = document.createElement('a');
      try {
        anchor.href = url; anchor.download = `extra-hours-confirmation-${requestId}.txt`;
        document.body.appendChild(anchor); anchor.click();
      } finally { anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
    } catch {
      if (!operation.signal.aborted) {
        setDownloadError('Unable to download. Refresh to check that the settlement is still available, then retry.');
        setAttempt(value => value + 1);
      }
    } finally {
      if (pending.current === operation) pending.current = null;
      if (!operation.signal.aborted) setDownloading(false);
    }
  }
  return <section className="mx-auto max-w-2xl space-y-4">
    <h1 className="text-2xl font-bold">Extra-hours settlement document</h1>
    <Link className="underline" to="/student/extra-hours">Back to Extra Hours</Link>
    <PaymentConfirmationPanel confirmation={loading ? null : result?.data} loading={loading} error={!loading && result?.error}
      onDownload={download} downloading={downloading} downloadError={downloadError} />
    <button type="button" disabled={loading || downloading} onClick={() => setAttempt(value => value + 1)}>Refresh confirmation</button>
  </section>;
}

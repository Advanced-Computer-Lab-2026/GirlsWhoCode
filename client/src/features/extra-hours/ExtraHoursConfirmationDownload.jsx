import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { buttonVariants } from '../../components/ui/button-variants.js';
import { downloadExtraHoursConfirmation } from '../../api/extraHoursConfirmations.js';

/** Download the authenticated, server-verified document without navigating away. */
export function ExtraHoursConfirmationDownload({ requestId, paid = false, className = '' }) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(null);
  useEffect(() => () => active.current?.abort(), []);

  async function download() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setDownloading(true);
    setError('');
    try {
      const blob = await downloadExtraHoursConfirmation(requestId, { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (blob.type.split(';')[0] !== 'application/pdf') throw new Error('Expected a PDF document.');
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      try {
        anchor.href = url;
        anchor.download = paid ? 'extra-hours-payment-receipt.pdf' : 'extra-hours-installment-confirmation.pdf';
        document.body.appendChild(anchor);
        anchor.click();
      } finally {
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        const status = failure.response?.status;
        setError(status === 409 || status === 404
          ? 'Your verified document is not available yet. Refresh the request to check its status.'
          : 'We couldn\'t download the document. Please try again.');
      }
    } finally {
      if (active.current === controller) active.current = null;
      if (!controller.signal.aborted) setDownloading(false);
    }
  }

  return <div className="space-y-2">
    <button type="button" onClick={download} disabled={downloading}
      className={`${buttonVariants({ variant: 'outline', size: 'sm' })} ${className}`}>
      <Download size={15} aria-hidden="true" />
      {downloading ? 'Preparing document…' : paid ? 'Download receipt (PDF)' : 'Download installment confirmation'}
    </button>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}

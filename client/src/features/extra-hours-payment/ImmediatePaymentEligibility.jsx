import { useCallback } from 'react';
import { getPaymentEligibility } from '../../api/extraHoursPayments.js';
import { useExtraHoursResource } from '../extra-hours/useExtraHoursResource.js';
import ImmediatePaymentPanel from './ImmediatePaymentPanel.jsx';

// Only the server eligibility response supplies the preview amount.
export default function ImmediatePaymentEligibility({ requestId }) {
  const loader = useCallback(async signal => ({ data: await getPaymentEligibility(requestId, { signal }) }), [requestId]);
  const resource = useExtraHoursResource(loader);
  return <div className="space-y-3">
    {resource.loading ? <p role="status">Checking immediate-payment availability...</p>
      : resource.error ? <p role="alert">{resource.error}</p>
        : resource.data?.data?.status === 'BLOCKED'
          ? <ImmediatePaymentPanel eligibility={resource.data.data} />
          : <p role="status">This request is not eligible for immediate payment.</p>}
    <button type="button" disabled={resource.loading} onClick={resource.retry}>Refresh payment availability</button>
  </div>;
}

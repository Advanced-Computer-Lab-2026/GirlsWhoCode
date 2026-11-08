import { useCallback, useState } from 'react';
import { getPaymentEligibility } from '../../api/extraHoursPayments.js';
import { getMyWallet } from '../../api/wallets.js';
import { getExtraHours } from '../../api/extraHours.js';
import { PaymentStatus } from '../extra-hours/PaymentStatus.jsx';
import { useExtraHoursResource } from '../extra-hours/useExtraHoursResource.js';
import ImmediatePaymentPanel from './ImmediatePaymentPanel.jsx';

// Only the server eligibility response supplies the preview amount.
export default function ImmediatePaymentEligibility({ requestId }) {
  const [selectedMethod, setSelectedMethod] = useState('');
  const loader = useCallback(async signal => {
    const [data, request] = await Promise.all([
      getPaymentEligibility(requestId, { signal }), getExtraHours(requestId, { signal }),
    ]);
    // A wallet outage must not hide the authoritative request outcome.
    let wallet = null, walletError = '';
    if (data.status === 'BLOCKED') {
      try { wallet = (await getMyWallet({ signal })).data; }
      catch { walletError = 'Wallet balance could not be loaded. Refresh to try again.'; }
    }
    return { data, request: request.data, wallet, walletError };
  }, [requestId]);
  const resource = useExtraHoursResource(loader);
  const current = !resource.loading && !resource.error ? resource.data : null;
  const activeRequest = !current?.request || (current.request.requestStatus === 'submitted'
    && current.request.coordinatorDecision === 'approved' && current.request.settlementStatus === 'payment_pending');
  return <div className="space-y-3">
    {current?.request && <PaymentStatus request={current.request} />}
    {current?.walletError && <p role="alert">{current.walletError}</p>}
    {resource.loading ? <p role="status">Checking immediate-payment availability...</p>
      : resource.error ? <p role="alert">{resource.error}</p>
        : resource.data?.data?.status === 'BLOCKED' && activeRequest
          ? <ImmediatePaymentPanel eligibility={resource.data.data} walletBalance={current.wallet?.balance}
              walletCurrency={current.wallet?.currency} selectedMethod={selectedMethod} onMethodChange={setSelectedMethod} />
          : <p role="status">This request is not eligible for immediate payment.</p>}
    <button type="button" disabled={resource.loading} onClick={resource.retry}>Refresh payment availability</button>
  </div>;
}

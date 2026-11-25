import { RequestBadge } from './ExtraHoursUI.jsx';

const messages = {
  not_started: 'Settlement has not started. Approval alone does not activate extra hours.',
  awaiting_payment_choice: 'Awaiting payment choice. Extra hours remain inactive until successful payment or confirmed installment settlement.',
  payment_pending: 'Payment confirmation is pending. Extra hours remain inactive until settlement is confirmed.',
  paid: 'Payment received. Schedule authorization is checked separately; approval alone does not add courses.',
  deferred_to_next_installment: 'Settlement confirmed for the next university installment. Schedule authorization is checked separately.',
  failed: 'Payment failed. This payment does not authorize extra hours.',
  cancelled: 'Settlement was cancelled. This settlement does not authorize extra hours.',
  refunded: 'Payment was refunded. This refunded settlement does not authorize extra hours.',
};

export function PaymentStatus({ request, compact = false }) {
  if (request.coordinatorDecision !== 'approved') return null;
  if (request.paymentReviewRequired) return <section className={compact ? "ceh-payment-note" : "eh-payment-status eh-payment-status--pending"} aria-label="Payment status">
    {!compact && <h2>Payment requires review</h2>}
    <p role="alert">Extra-hours authorization is paused. Do not make another payment while the existing payment is being reviewed.</p>
  </section>;
  const status = request.settlementStatus;
  const tone = ['not_started', 'awaiting_payment_choice', 'payment_pending'].includes(status) ? 'pending'
    : status === 'failed' ? 'failed' : ['paid', 'deferred_to_next_installment'].includes(status) ? 'settled' : 'neutral';
  const historical = request.requestStatus !== 'submitted' || ['cancelled', 'refunded'].includes(status);
  return <section className={compact ? "ceh-payment-note" : `eh-payment-status eh-payment-status--${tone}`} aria-label="Payment status">
    {!compact && <div className="eh-payment-heading"><h2>Payment status</h2><RequestBadge value={status} /></div>}
    <p>{messages[status] ?? 'Settlement information is unavailable. Approval alone does not activate extra hours.'}</p>
    {historical && <p className="eh-payment-history">Historical approved request. Request and settlement statuses are recorded separately above.</p>}
  </section>;
}

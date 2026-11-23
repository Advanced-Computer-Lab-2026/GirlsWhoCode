/** Shape-aware placeholders for every payment drawer state. No placeholder implies a paid result. */
export function ExtraHoursPaymentSkeleton({ variant = 'method', embedded = true }) {
  const timing = variant === 'timing';
  const method = variant === 'method';
  const receipt = variant === 'receipt';
  const request = variant === 'request';
  const deferral = variant === 'deferral';
  const block = (className, key) => <span key={key} className={`eh-skeleton-piece ${className}`} />;
  const content = <div className={`eh-skeleton-stage eh-skeleton-${variant}`} role="status" aria-busy="true" aria-label={`Loading ${request ? 'request details' : receipt ? 'receipt details' : timing ? 'payment timing' : deferral ? 'installment details' : 'payment methods'}`}>
    <span className="sr-only">Loading details…</span>
    <div aria-hidden="true">
      {request ? <>
        <div className="eh-skeleton-request-tabs">{block('eh-skeleton-tab', 'overview')}{block('eh-skeleton-tab', 'history')}</div>
        <div className="eh-skeleton-request-status">{block('eh-skeleton-heading', 'status')}{block('eh-skeleton-line', 'body')}{block('eh-skeleton-line short', 'short')}</div>
        <div className="eh-skeleton-request-charges">{block('eh-skeleton-heading', 'charges')}{block('eh-skeleton-line', 'line1')}{block('eh-skeleton-line short', 'line2')}{block('eh-skeleton-amount', 'total')}</div>
      </> : receipt ? <>
        <div className="eh-skeleton-receipt-head"><span className="eh-skeleton-round" /><div>{block('eh-skeleton-eyebrow', 'eyebrow')}{block('eh-skeleton-heading', 'success')}{block('eh-skeleton-line short', 'description')}</div></div>
        <div className="eh-skeleton-receipt-total">{block('eh-skeleton-eyebrow', 'paid')}{block('eh-skeleton-total', 'total')}</div>
        <div className="eh-skeleton-receipt-facts">{block('eh-skeleton-line', 'method')}{block('eh-skeleton-line short', 'date')}</div>
        {block('eh-skeleton-action', 'download')}
      </> : <>
        <div className="eh-skeleton-summary">{block('eh-skeleton-caption', 'caption')}{block('eh-skeleton-amount', 'amount')}</div>
        {method && <div className="eh-skeleton-balance">{block('eh-skeleton-caption', 'balance')}{block('eh-skeleton-caption narrow', 'balanceval')}</div>}
        {block('eh-skeleton-heading', 'legend')}
        <div className="eh-skeleton-choices">{[0, 1].map(i => <div className="eh-skeleton-choice" key={i}><span className="eh-skeleton-choice-dot" /><div>{block('eh-skeleton-line', `label${i}`)}{block('eh-skeleton-line short', `description${i}`)}</div><span className="eh-skeleton-radio" /></div>)}</div>
        {block('eh-skeleton-action', 'continue')}
      </>}
    </div>
  </div>;
  if (embedded) return content;
  return <div className="eh-skeleton-full-drawer">
    <div className="eh-skeleton-header" aria-hidden="true">
      {block('eh-skeleton-back', 'back')}
      {block('eh-skeleton-page-title', 'title')}
      {block('eh-skeleton-caption', 'term')}
      {!request && <div className="eh-skeleton-stepper"><span className="eh-skeleton-step"/><span className="eh-skeleton-connector"/><span className="eh-skeleton-step"/><span className="eh-skeleton-connector"/><span className="eh-skeleton-step"/></div>}
    </div>
    {content}
  </div>;
}

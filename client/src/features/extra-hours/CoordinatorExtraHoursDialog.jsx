import { useCallback, useState } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '../../components/ui/dialog.jsx';
import { Button } from '../../components/ui/button.jsx';
import { getExtraHours } from '../../api/extraHours.js';
import { useExtraHoursResource } from './useExtraHoursResource.js';
import { CoordinatorExtraHoursReview } from './CoordinatorExtraHoursReview.jsx';
import { DecisionForm } from './DecisionForm.jsx';
import { DecisionConfirmation } from './DecisionFeedback.jsx';

export function CoordinatorExtraHoursDialog({ requestId, onClose, onSaved }) {
  const loader = useCallback(signal => getExtraHours(requestId, { signal }), [requestId]);
  const resource = useExtraHoursResource(loader);
  const [formState, setFormState] = useState({ dirty: false, saving: false });
  const [confirmClose, setConfirmClose] = useState(false);
  const [saved, setSaved] = useState(null);
  const request = resource.data?.data;
  const canDecide = !saved && request?.coordinatorDecision === 'pending' && request?.requestStatus === 'submitted' && request?.settlementStatus === 'not_started';
  function close() {
    if (formState.saving) return;
    if (formState.dirty && !saved) { setConfirmClose(true); return; }
    onClose();
  }
  function handleSaved(decision) {
    setSaved(decision);
    setFormState({ dirty: false, saving: false });
    resource.retry();
    onSaved?.();
  }
  return <Dialog open onOpenChange={open => { if (!open) close(); }}>
    <DialogContent className="extra-hours eh-request-details ceh-coordinator ceh-review-dialog" showCloseButton={false}>
      <header className="ceh-dialog-heading">
        <div><DialogTitle>Review extra-hours request</DialogTitle><DialogDescription>Review course charges and eligibility, then record your decision.</DialogDescription></div>
        <Button type="button" variant="outline" onClick={close} disabled={formState.saving}>Close</Button>
      </header>
      {confirmClose && <section className="ceh-discard-confirmation" role="alert" aria-label="Unsaved response note">
        <p>Your response note has not been saved. Discard it and close?</p>
        <Button type="button" variant="outline" onClick={() => setConfirmClose(false)}>Keep reviewing</Button>
        <Button type="button" variant="destructive" onClick={onClose}>Discard note</Button>
      </section>}
      {saved && <DecisionConfirmation decision={saved} />}
      {resource.loading ? <p role="status">Loading request...</p> : resource.error ? <div role="alert"><p>{resource.error}</p><Button type="button" onClick={resource.retry}>Try again</Button></div> :
        <CoordinatorExtraHoursReview request={request} canDecide={canDecide}>
          {canDecide && <DecisionForm request={request} onSaved={handleSaved} onStateChange={setFormState} />}
        </CoordinatorExtraHoursReview>}
    </DialogContent>
  </Dialog>;
}

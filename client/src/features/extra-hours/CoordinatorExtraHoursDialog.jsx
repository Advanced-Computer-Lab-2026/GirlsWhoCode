import { useCallback, useState } from 'react';
import { ActionDialog } from '../../components/shared/ActionDialog.jsx';
import { Button } from '../../components/ui/button.jsx';
import { Clock } from 'lucide-react';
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
  return (
    <ActionDialog
      open
      onClose={close}
      title="Review extra-hours request"
      description="Review course charges and eligibility, then record your decision."
      icon={Clock}
      busy={formState.saving}
      className="ceh-coordinator-dialog extra-hours ceh-coordinator"
    >
      {confirmClose && (
        <section className="ceh-discard-confirmation mb-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3" role="alert" aria-label="Unsaved response note">
          <p className="text-sm text-amber-900 mb-2">Your response note has not been saved. Discard it and close?</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setConfirmClose(false)}>Keep reviewing</Button>
            <Button type="button" variant="destructive" size="sm" onClick={onClose}>Discard note</Button>
          </div>
        </section>
      )}
      {saved && <DecisionConfirmation decision={saved} />}
      {resource.loading ? (
        <p role="status" className="text-center py-6 text-sm text-muted-foreground">Loading request...</p>
      ) : resource.error ? (
        <div role="alert" className="p-4 rounded-xl bg-red-50 text-red-700 text-sm flex flex-col gap-2 items-center">
          <p>{resource.error}</p>
          <Button type="button" size="sm" variant="outline" onClick={resource.retry}>Try again</Button>
        </div>
      ) : (
        <CoordinatorExtraHoursReview request={request} canDecide={canDecide}>
          {canDecide && <DecisionForm request={request} onSaved={handleSaved} onStateChange={setFormState} />}
        </CoordinatorExtraHoursReview>
      )}
    </ActionDialog>
  );
}

export default CoordinatorExtraHoursDialog;

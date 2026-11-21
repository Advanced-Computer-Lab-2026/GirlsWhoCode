import { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Info, X } from 'lucide-react';
import { Button } from '../../components/ui/button.jsx';
import { Link } from 'react-router-dom';
import { classifyStudentError, describeStudentError, describeStudentWriteError } from './studentScheduleErrors.js';
import { canRequestAdvisingSlotChange } from './studentTimetableLayout.js';
import { ClassDetailsCard } from '../../components/scheduling/ClassDetailsCard.jsx';
import { ScheduleListSkeleton } from '../../components/scheduling/WeeklyTimetableSkeleton.jsx';
import { RequestHistoryList } from '../../components/scheduling/RequestHistoryList.jsx';
import {
  createSlotChangeRequest,
  getMySlotChangeRequests,
  withdrawSlotChangeRequest,
} from '../../api/slotChangeRequests.js';

/** Student request history and contextual class details, hidden until requested. */
export function SlotChangeRequestsPanel({ termId, schedule, advisingDeadline, selectedClass, onCloseClass }) {
  const [history,setHistory] = useState({status:'loading',requests:[]});
  const [reload,setReload] = useState(0);
  const [historyOpen,setHistoryOpen] = useState(false);
  const [showForm,setShowForm] = useState(false);
  const [preferenceNote,setPreferenceNote] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [authExpired,setAuthExpired] = useState(false);
  const [submissionUncertain,setSubmissionUncertain] = useState(false);
  const [notice,setNotice] = useState('');
  const [pendingWithdrawalId,setPendingWithdrawalId] = useState(null);
  const dialogRef = useRef(null);
  const isOpen = historyOpen || Boolean(selectedClass);
  const view = selectedClass ? 'class' : 'history';
  const canSubmit = Boolean(selectedClass) && canRequestAdvisingSlotChange(schedule,advisingDeadline);

  useEffect(() => {
    const controller=new AbortController();
    setHistory({status:'loading',requests:[]});
    getMySlotChangeRequests(termId,controller.signal).then(requests => {
      if(!controller.signal.aborted) setHistory({status:'success',requests:Array.isArray(requests)?requests:[]});
    }).catch(err => {
      if(!controller.signal.aborted) setHistory({status:'error',requests:[],error:describeStudentError(err,'request history'),authExpired:classifyStudentError(err)==='auth'});
    });
    return ()=>controller.abort();
  },[termId,reload]);
  useEffect(() => {
    const dialog=dialogRef.current;
    if(!dialog) return;
    if(isOpen && !dialog.open) dialog.showModal();
    else if(!isOpen && dialog.open) dialog.close();
  },[isOpen]);
  useEffect(()=>{setShowForm(false);setPreferenceNote('');setError('');setSubmissionUncertain(false);},[selectedClass?.key]);

  function close(){setHistoryOpen(false);setShowForm(false);setPendingWithdrawalId(null);onCloseClass?.();}
  async function submit(event){
    event.preventDefault();
    if(!canSubmit || busy || submissionUncertain || !selectedClass) return;
    setBusy(true);setError('');setAuthExpired(false);setNotice('');
    try{
      await createSlotChangeRequest({termId,courseOfferingId:selectedClass.courseOfferingId,currentSlotId:selectedClass.slotId,preferenceNote});
      setNotice('Your request was submitted. Your Advisor or Coordinator will review it.');
      setHistoryOpen(true);
      onCloseClass?.();
      setShowForm(false);setPreferenceNote('');
      setReload(x=>x+1);
    }catch(err){
      setError(describeStudentWriteError(err,'slot-change request'));
      setAuthExpired(classifyStudentError(err)==='auth');
      // The server may have completed a timed-out submission: check history before trying again.
      if(['timeout','network'].includes(classifyStudentError(err))) setSubmissionUncertain(true);
      if(['timeout','network','conflict'].includes(classifyStudentError(err))) setReload(x=>x+1);
    }
    finally{setBusy(false);}
  }
  async function withdraw(id){
    if(busy) return;
    setPendingWithdrawalId(id); // Confirm in the existing request panel, not a browser dialog.
  }
  async function confirmWithdrawal(){
    if(busy || !pendingWithdrawalId) return;
    const id = pendingWithdrawalId;
    setBusy(true);setError('');setAuthExpired(false);setNotice('');
    try{
      await withdrawSlotChangeRequest(id);
      setNotice('Request withdrawn.');
      setPendingWithdrawalId(null);
      setReload(x=>x+1);
    }catch(err){
      setError(describeStudentWriteError(err,'withdrawal'));
      setAuthExpired(classifyStudentError(err)==='auth');
      if(['timeout','network','conflict','forbidden'].includes(classifyStudentError(err))) setReload(x=>x+1);
    }
    finally{setBusy(false);}
  }
  const count=history.requests.length;
  const showTrigger=Boolean(schedule?.state==='READY_FOR_STUDENT_REVIEW' || schedule?.state==='PROCESSED' || count || history.status==='error');
  return (
    <>
      {showTrigger && <button type="button" onClick={()=>{setHistoryOpen(true);onCloseClass?.();setError('');setPendingWithdrawalId(null);}}
        aria-haspopup="dialog" aria-label={history.status==='error' ? 'View slot-change requests, history unavailable' : `View slot-change requests, ${count} total`}
        className="inline-flex h-9 items-center gap-2 rounded-lg border border-[color:var(--guc-schedule-info-border)] bg-[color:var(--guc-schedule-info-bg)] px-3 text-xs font-semibold text-[color:var(--guc-schedule-info-text)] hover:bg-[color:var(--guc-schedule-info-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--guc-schedule-focus)] print:hidden">
        <ArrowLeftRight className="size-4" aria-hidden="true"/> Requests ({history.status==='error'?'Unavailable':history.status==='loading'?'…':count})
      </button>}
      <dialog ref={dialogRef} onClose={close} aria-label={view==='history'?'Slot-change requests':'Class details'}
        onClick={event => {
          // Native dialog handles Escape; clicking its backdrop also dismisses it.
          if (event.target !== dialogRef.current) return;
          const rect = event.currentTarget.getBoundingClientRect();
          if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
        }}
        className={view === 'class'
          ? 'fixed inset-0 m-auto h-fit max-h-[min(90dvh,680px)] w-[min(540px,calc(100vw-32px))] overflow-y-auto rounded-2xl border border-[color:var(--guc-schedule-line)] bg-card p-0 text-[color:var(--guc-schedule-ink)] shadow-[var(--guc-schedule-shadow-modal)] backdrop:bg-[color:var(--guc-schedule-scrim)] print:hidden'
          : 'fixed inset-y-0 right-0 left-auto m-0 ml-auto h-dvh max-h-dvh w-full max-w-[460px] overflow-y-auto border-l border-[color:var(--guc-schedule-line)] bg-card p-0 text-[color:var(--guc-schedule-ink)] shadow-[var(--guc-schedule-shadow-drawer)] backdrop:bg-[color:var(--guc-schedule-scrim)] print:hidden'}>
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[color:var(--guc-schedule-line)] bg-card px-5 py-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.09em] text-[color:var(--guc-schedule-muted)]">{view==='history'?'Advising requests':'Assigned class'}</p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight">{view==='history'?'Slot-change requests':'Class details'}</h2>
            {view==='history' && <p className="mt-1 text-xs text-[color:var(--guc-schedule-muted)]">Track decisions and Advisor responses.</p>}
          </div>
          <button type="button" onClick={close} aria-label="Close panel" className="grid size-9 shrink-0 place-items-center rounded-lg text-[color:var(--guc-schedule-muted)] hover:bg-[color:var(--guc-schedule-surface-muted)] focus-visible:outline-2 focus-visible:outline-[color:var(--guc-schedule-focus)]"><X className="size-5"/></button>
        </div>
        <div className="space-y-4 px-5 py-5">
          {notice && <p role="status" className="rounded-lg bg-[color:var(--guc-schedule-success-bg)] p-3 text-sm text-[color:var(--guc-schedule-success-text)]">{notice}</p>}
          {error && <p role="alert" className="rounded-lg bg-[color:var(--guc-schedule-error-bg)] p-3 text-sm text-[color:var(--guc-schedule-error-text)]">{error}{authExpired && <Link to="/login" className="ml-2 font-semibold underline">Sign in again</Link>}</p>}
          {view==='class' && selectedClass && (
            <>
              <ClassDetailsCard event={selectedClass} />
              {canSubmit && !showForm && <Button type="button" className="w-full" onClick={()=>setShowForm(true)}><ArrowLeftRight className="size-4"/> Request Slot Change</Button>}
              {canSubmit && showForm && <form onSubmit={submit} className="space-y-3 rounded-xl border border-[color:var(--guc-schedule-line)] p-4">
                <div><h3 className="font-semibold">Request a slot change</h3><p className="mt-1 text-xs text-[color:var(--guc-schedule-muted)]">Your Advisor or Coordinator decides whether a change is possible; your timetable won't change now.</p></div>
                <label htmlFor="request-preference-note" className="block text-sm font-medium">Preferred day or group (optional)</label>
                <textarea id="request-preference-note" disabled={busy} value={preferenceNote} onChange={e=>setPreferenceNote(e.target.value)} placeholder="E.g., I would prefer a later group on Wednesday." rows={3}
                  className="w-full rounded-lg border border-[color:var(--guc-schedule-control-border)] bg-card p-3 text-sm focus-visible:outline-2 focus-visible:outline-[color:var(--guc-schedule-focus)]"/>
                {submissionUncertain && <p role="status" className="text-xs text-[color:var(--guc-schedule-warning-text)]">Check request history before attempting to submit again. Return to this class only after confirming no request was created.</p>}
                <div className="flex gap-2"><Button type="button" variant="outline" onClick={()=>setShowForm(false)} disabled={busy}>Cancel</Button><Button type="submit" disabled={busy || submissionUncertain}>{busy?'Submitting…':'Submit request'}</Button></div>
              </form>}
              {!canSubmit && <p role="note" className="flex gap-2 rounded-lg bg-[color:var(--guc-schedule-surface-muted)] p-3 text-sm text-[color:var(--guc-schedule-muted)]"><Info className="mt-0.5 size-4 shrink-0"/> New requests are available only when your schedule is ready for student review and the advising deadline has not passed.</p>}
            </>
          )}
          {view==='history' && (
            <>
              {history.status==='loading' && <ScheduleListSkeleton /> }
              {history.status==='error' && <div className="space-y-2 rounded-lg border border-[color:var(--guc-schedule-error-border)] bg-[color:var(--guc-schedule-error-bg)] p-3"><p role="alert" className="text-sm text-[color:var(--guc-schedule-error-text)]">Couldn't load request history. {history.error}</p><div className="flex items-center gap-3"><Button type="button" variant="outline" size="sm" onClick={()=>setReload(v=>v+1)}>Retry history</Button>{history.authExpired && <Link to="/login" className="text-sm font-semibold underline">Sign in again</Link>}</div></div>}
              {history.status==='success' && count===0 && <div className="rounded-xl border border-[color:var(--guc-schedule-line)] bg-[color:var(--guc-schedule-surface-soft)] p-5"><h3 className="font-semibold">No requests for this term</h3><p className="mt-1 text-sm text-[color:var(--guc-schedule-muted)]">If you request a slot change during student review, you can track its status and response here.</p></div>}
              {pendingWithdrawalId && <div role="group" aria-label="Confirm withdrawal" className="sticky top-[94px] z-20 space-y-3 rounded-xl border border-[color:var(--guc-schedule-warning-border)] bg-[color:var(--guc-schedule-warning-bg)] p-4 shadow-sm">
                <p className="text-sm font-semibold text-[color:var(--guc-schedule-warning-text)]">Withdraw this pending request?</p>
                <p className="text-xs text-[color:var(--guc-schedule-warning-text)]">This will cancel the request. It won't change your schedule.</p>
                <div className="flex gap-2"><Button type="button" variant="outline" size="sm" disabled={busy} onClick={()=>setPendingWithdrawalId(null)}>Keep request</Button>
                  <Button type="button" size="sm" disabled={busy} onClick={confirmWithdrawal}>{busy?'Withdrawing…':'Withdraw request'}</Button></div>
              </div>}
              {history.status==='success' && count>0 && <RequestHistoryList requests={history.requests} canWithdraw={request => request.status === 'PENDING'} onWithdraw={withdraw} withdrawalBusy={busy || Boolean(pendingWithdrawalId)} />}
              {schedule?.state==='PROCESSED' && <p className="flex gap-2 rounded-lg bg-[color:var(--guc-schedule-surface-muted)] p-3 text-xs text-[color:var(--guc-schedule-muted)]"><Info className="size-4 shrink-0"/>Your schedule is finalized. New slot-change requests are unavailable.</p>}
            </>
          )}
        </div>
      </dialog>
    </>
  );
}

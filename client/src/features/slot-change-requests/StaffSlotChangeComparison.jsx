import { useState } from 'react';
import { Button } from '../../components/ui/button.jsx';
import { Badge } from '../../components/ui/badge.jsx';
import {
  RefreshCw,
  Clock,
  MapPin,
  Users,
  AlertTriangle,
  CheckCircle2,
  Calendar,
} from 'lucide-react';
import {
  StaffSlotChangeDecisionForm,
} from './StaffSlotChangeDecisionForm.jsx';
import { weekdayLabel } from '../../lib/weekdays.js';
import {
  useStaffSlotChangeComparison,
} from './useStaffSlotChangeComparison.js';

const components = {
  LECTURE: 'Lecture',
  TUTORIAL: 'Tutorial',
  LAB: 'Lab',
};

export function StaffSlotChangeComparison({
  requestId,
  request,
  onDecided,
  onPendingChange,
  onReloadRequest,
  decisionPending = false,
}) {
  const {
    status,
    data,
    error,
    refresh,
  } = useStaffSlotChangeComparison(requestId);

  const [selectedSlotId, setSelectedSlotId] = useState('');

  const loading = status === 'loading';

  const alternatives = data?.alternatives ?? [];
  const availableAlternatives = alternatives.filter((g) => g.isAvailable);

  return (
    <div
      aria-label="Current and alternative slot comparison"
      aria-busy={loading}
      className="space-y-4 pt-1"
    >
      {/* ── HEADER WITH REFRESH ── */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-border pb-2.5">
        <div>
          <h3 className="text-xs font-bold text-slate-900 dark:text-foreground">
            Schedule & Group Alternatives Comparison
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-muted-foreground">
            Real-time seat counts and timetable conflict analysis for this offering.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={refresh}
          disabled={loading || decisionPending}
          className="h-8 gap-1.5 text-xs text-slate-600 dark:text-slate-300"
        >
          <RefreshCw className={`size-3 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Refreshing…' : 'Refresh'}
        </Button>
      </div>

      {loading && (
        <p role="status" className="text-xs text-slate-500 py-2">
          Checking timetable clashes and live seat capacities…
        </p>
      )}

      {status === 'error' && (
        <div className="space-y-2 p-3 rounded-xl bg-red-50 text-xs text-red-700">
          <p role="alert">{error}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={decisionPending}
          >
            Try again
          </Button>
        </div>
      )}

      {status === 'success' && data && (
        <>
          {/* Offering status alerts if any */}
          {!data.isPublished && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-600 shrink-0" />
              <span>
                This course offering is unpublished. Its groups are currently unavailable for student transfer.
              </span>
            </div>
          )}

          {!data.requestSlotStillAssigned && (
            <div className="p-3 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700">
              Note: The original requested slot is no longer assigned to this student. Showing the student's current assignment below.
            </div>
          )}

          {/* ── 1. CURRENT ASSIGNED GROUP (VISUAL ANCHOR #1) ── */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-border bg-slate-50/80 dark:bg-muted/30 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-muted-foreground flex items-center gap-1.5">
                <Calendar className="size-3 text-slate-500" />
                Currently Assigned Group
              </span>
              <Badge variant="outline" className="font-semibold text-[11px] bg-white dark:bg-card">
                Group {data.currentGroup?.groupNumber ?? '—'} (Current)
              </Badge>
            </div>

            {data.currentGroup?.slots && data.currentGroup.slots.length > 0 ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {data.currentGroup.slots.map((slot) => (
                  <div
                    key={slot.slotId}
                    className="flex flex-wrap items-center gap-2 text-xs text-slate-800 dark:text-slate-200 p-2 rounded-lg bg-white dark:bg-card border border-slate-100 dark:border-border/60"
                  >
                    <span className="font-bold">
                      {weekdayLabel(slot.day)}
                    </span>
                    <span className="text-slate-500">
                      {slot.startTime}–{slot.endTime}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-600 dark:text-slate-400">
                      Room {slot.room}
                    </span>
                    <span className="ml-auto text-[11px] text-slate-500 font-medium">
                      {slot.remainingCapacity}/{slot.maximumCapacity} seats
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">No meeting slots found for current group.</p>
            )}
          </div>

          {/* ── 2. ALTERNATIVE GROUPS (VISUAL ANCHOR #2) ── */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-muted-foreground">
                Alternative Groups ({alternatives.length} total · {availableAlternatives.length} available)
              </span>
            </div>

            {alternatives.length === 0 ? (
              <p className="text-xs text-slate-500 italic p-3 bg-slate-50 rounded-lg">
                No alternative groups exist for this component in the selected offering.
              </p>
            ) : (
              <div className="space-y-2">
                {alternatives.map((group) => {
                  const isSelected = group.slotIds.includes(selectedSlotId);

                  return (
                    <div
                      key={group.groupNumber}
                      className={`p-3 rounded-xl border transition-all ${
                        isSelected
                          ? 'border-emerald-500 bg-emerald-50/30 dark:bg-emerald-950/20 ring-1 ring-emerald-500'
                          : group.isAvailable
                          ? 'border-slate-200 dark:border-border bg-white dark:bg-card hover:border-slate-300'
                          : 'border-slate-100 dark:border-border/40 bg-slate-50/50 dark:bg-muted/10 opacity-75'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-100 dark:border-border/40">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-foreground">
                            Group {group.groupNumber}
                          </span>

                          {group.isAvailable ? (
                            <Badge className="bg-emerald-500/10 text-emerald-700 border-emerald-500/30 text-[10px] font-semibold">
                              Available · {group.remainingCapacity} seats left
                            </Badge>
                          ) : group.hasClash ? (
                            <Badge className="bg-amber-500/10 text-amber-700 border-amber-500/30 text-[10px] font-semibold">
                              Timetable Clash
                            </Badge>
                          ) : group.isFull ? (
                            <Badge variant="outline" className="text-slate-400 text-[10px]">
                              Full (0 seats)
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-slate-400 text-[10px]">
                              Unavailable
                            </Badge>
                          )}
                        </div>

                        {/* Action selector button for available groups */}
                        {request?.status === 'PENDING' && group.isAvailable && (
                          <button
                            type="button"
                            onClick={() => {
                              const firstSlot = group.slots[0]?.slotId;
                              if (firstSlot) setSelectedSlotId(firstSlot);
                            }}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 border border-slate-200'
                            }`}
                          >
                            {isSelected ? 'Selected ✓' : 'Select Group'}
                          </button>
                        )}
                      </div>

                      {/* Meetings in this alternative group */}
                      <div className="grid gap-1.5 sm:grid-cols-2 pt-2 text-xs">
                        {group.slots.map((slot) => (
                          <div
                            key={slot.slotId}
                            className="flex items-center gap-2 text-slate-700 dark:text-slate-300"
                          >
                            <span className="font-semibold">{weekdayLabel(slot.day)}</span>
                            <span>{slot.startTime}–{slot.endTime}</span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-500">Room {slot.room}</span>
                          </div>
                        ))}
                      </div>

                      {/* Clash details if any */}
                      {group.hasClash && group.clashes.length > 0 && (
                        <div className="mt-2 pt-1.5 border-t border-slate-100 dark:border-border/40 text-[11px] text-amber-700 dark:text-amber-400 space-y-0.5">
                          {group.clashes.map((clash) => (
                            <div
                              key={`${clash.slotId}-${clash.conflictingSlotId}`}
                              className="flex items-center gap-1.5"
                            >
                              <AlertTriangle className="size-3 text-amber-600 shrink-0" />
                              <span>
                                Conflicts with <strong>{clash.courseCode ?? 'Course'}</strong> ({weekdayLabel(clash.day)} {clash.startTime}–{clash.endTime})
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* ── 3. DECISION FORM (ONLY SHOWN FOR PENDING REQUESTS) ── */}
      {request?.status === 'PENDING' && (
        <StaffSlotChangeDecisionForm
          request={request}
          comparison={status === 'success' ? data : null}
          selectedSlotId={selectedSlotId}
          onSelectSlotId={setSelectedSlotId}
          onDecided={onDecided}
          onPendingChange={onPendingChange}
          onReloadRequest={onReloadRequest}
        />
      )}
    </div>
  );
}

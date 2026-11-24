import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  X,
  UserPlus,
  RefreshCw,
  Search,
  Check,
  AlertCircle,
  LoaderCircle,
} from 'lucide-react';
import { ActionDialog } from './ActionDialog.jsx';
import { assignAdvisor } from '../../services/advisorService.js';

function getInitials(name) {
  if (!name) return '??';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * AdvisorAssignmentDialog
 *
 * An accessible, searchable dialog for assigning or reassigning an advising student to an advisor.
 * Built on the unified ActionDialog component following the GUC winter design system.
 *
 * Features:
 * - Uses shared ActionDialog with backdrop, focus trapping, and header icon/title/close.
 * - Real-time searchable filtering by advisor full name or GUC email.
 * - Spacious in-flow advisor list (5-6 visible at once) that never gets cut off by modal containers.
 * - Pinned modal actions (Cancel & Assign/Reassign buttons always visible).
 * - Distinct visual differentiation:
 *     - "assign" mode: UserPlus icon for initial advisor allocation.
 *     - "reassign" mode: RefreshCw icon and current advisor release indicator.
 * - Strict adherence to backend schema: { studentGucEmail, advisorGucEmail, action }
 */
export default function AdvisorAssignmentDialog({
  open = false,
  student = null,
  mode = 'assign', // 'assign' | 'reassign'
  advisors = [],
  onClose,
  onSuccess,
}) {
  const inputId = useId();
  const searchInputRef = useRef(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedAdvisorEmail, setSelectedAdvisorEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isReassign = mode === 'reassign';

  // Filter only active advisors
  const activeAdvisors = useMemo(() => {
    return (advisors || []).filter((advisor) => {
      if (!advisor.gucEmail) return false;
      if (advisor.advisorMembershipActive !== undefined) {
        return Boolean(advisor.advisorMembershipActive);
      }
      return true;
    });
  }, [advisors]);

  // Filtered advisors based on search input
  const filteredAdvisors = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return activeAdvisors;
    return activeAdvisors.filter((adv) => {
      const name = (adv.label || adv.fullName || '').toLowerCase();
      const email = (adv.gucEmail || '').toLowerCase();
      return name.includes(term) || email.includes(term);
    });
  }, [activeAdvisors, searchTerm]);

  // Reset state when modal opens/closes
  useEffect(() => {
    if (open) {
      setSearchTerm('');
      setSelectedAdvisorEmail('');
      setError('');
      setLoading(false);
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    }
  }, [open, student]);

  if (!open || !student) return null;

  const currentAdvisorName =
    student.assignedAdvisor?.fullName ||
    student.assignedAdvisor?.name ||
    'Current Advisor';
  const currentAdvisorEmail =
    student.assignedAdvisor?.gucEmail || student.assignedAdvisor?.email || '';

  function handleSelectAdvisor(adv) {
    setSelectedAdvisorEmail(adv.gucEmail);
    setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (loading) return;

    const studentEmail = (student.gucEmail || '').trim();
    const advisorEmail = selectedAdvisorEmail.trim();

    if (!studentEmail) {
      setError('Student email is missing.');
      return;
    }

    if (!advisorEmail) {
      setError('Please select an active academic advisor from the list.');
      return;
    }

    if (
      isReassign &&
      currentAdvisorEmail &&
      advisorEmail.toLowerCase() === currentAdvisorEmail.toLowerCase()
    ) {
      setError(
        'This student is already assigned to this advisor. Please select a different advisor.'
      );
      return;
    }

    try {
      setLoading(true);
      setError('');

      await assignAdvisor(
        studentEmail,
        advisorEmail,
        isReassign ? 'reassign' : 'assign'
      );

      onSuccess?.();
      onClose?.();
    } catch (err) {
      setError(err.message || 'Unable to complete advisor assignment.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <ActionDialog
      open={Boolean(open && student)}
      onClose={onClose}
      title={isReassign ? 'Reassign Academic Advisor' : 'Assign Academic Advisor'}
      description={
        isReassign
          ? 'Transfer student to another faculty advisor'
          : 'Initial allocation for unassigned student'
      }
      icon={isReassign ? RefreshCw : UserPlus}
      busy={loading}
      className="advisor-assignment-dialog"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* Target Student Identity Card */}
        <div className="action-dialog-context flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
              Target Student
            </span>
            <strong className="text-slate-900 text-sm block">
              {student.fullName || student.name || 'Advising Student'}
            </strong>
            <span className="text-slate-600 text-xs">{student.gucEmail}</span>
          </div>
          {student.studentNumber && (
            <span className="px-2.5 py-1 font-mono text-xs font-bold text-slate-700 bg-white/80 border border-slate-300 rounded-lg shadow-2xs">
              {student.studentNumber}
            </span>
          )}
        </div>

        {/* If Reassign: Current Advisor being released */}
        {isReassign && (
          <div className="p-3 bg-amber-100/70 border border-amber-300/80 rounded-xl space-y-1">
            <span className="text-[10px] font-bold text-amber-900 uppercase tracking-wider block">
              Current Assigned Advisor
            </span>
            <div className="flex items-center justify-between">
              <div>
                <strong className="text-slate-800 text-xs font-semibold block">
                  {currentAdvisorName}
                </strong>
                {currentAdvisorEmail && (
                  <span className="text-slate-600 text-[11px] block">
                    {currentAdvisorEmail}
                  </span>
                )}
              </div>
              <span className="px-2 py-0.5 text-[10px] font-semibold text-rose-800 bg-rose-100 border border-rose-300 rounded">
                Releasing
              </span>
            </div>
          </div>
        )}

        {/* Searchable Advisor Selection Section */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor={`${inputId}-search`}
              className="block font-semibold text-slate-800 text-xs"
            >
              {isReassign ? 'Select New Academic Advisor' : 'Select Academic Advisor'}
            </label>
            <span className="text-[10px] text-slate-500 font-medium">
              {filteredAdvisors.length}{' '}
              {filteredAdvisors.length === 1 ? 'advisor' : 'advisors'}{' '}
              {searchTerm.trim() ? 'matching' : 'available'}
            </span>
          </div>

          {/* Filter Search Input */}
          <div className="relative">
            <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
              <Search size={15} />
            </div>
            <input
              ref={searchInputRef}
              id={`${inputId}-search`}
              type="text"
              autoComplete="off"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setError('');
              }}
              placeholder="Type name or email to filter faculty advisors..."
              disabled={loading}
              className="w-full h-10 pl-9 pr-8 text-xs bg-white border border-slate-300 rounded-lg shadow-2xs focus:ring-2 focus:ring-amber-800/20 focus:border-amber-700 focus:outline-none transition disabled:bg-slate-50"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  searchInputRef.current?.focus();
                }}
                className="absolute inset-y-0 right-0 flex items-center pr-2.5 text-slate-400 hover:text-slate-600"
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* In-Flow Advisor List (Never clipped, 5-6 visible at once) */}
          <div className="border border-slate-300/80 rounded-xl overflow-hidden bg-white shadow-2xs">
            <ul
              role="listbox"
              className="max-h-56 overflow-y-auto divide-y divide-slate-100 text-xs"
            >
              {filteredAdvisors.length === 0 ? (
                <li className="px-4 py-6 text-center text-slate-400 space-y-1">
                  <p className="font-medium text-slate-600">
                    No active advisors match "{searchTerm}"
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="text-[11px] text-slate-500 underline hover:text-slate-800"
                  >
                    Clear search filter
                  </button>
                </li>
              ) : (
                filteredAdvisors.map((adv) => {
                  const isSelected = selectedAdvisorEmail === adv.gucEmail;
                  const isCurrent =
                    isReassign &&
                    currentAdvisorEmail &&
                    adv.gucEmail?.toLowerCase() === currentAdvisorEmail.toLowerCase();
                  const initials = getInitials(adv.fullName || adv.label || adv.gucEmail);

                  return (
                    <li
                      key={adv.value || adv.gucEmail}
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        if (!isCurrent) handleSelectAdvisor(adv);
                      }}
                      className={`flex items-center justify-between px-3.5 py-2.5 cursor-pointer transition select-none ${
                        isCurrent
                          ? 'bg-slate-50/70 opacity-40 cursor-not-allowed'
                          : isSelected
                          ? 'bg-amber-100/70 border-l-4 border-amber-700 font-medium'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 ${
                            isSelected
                              ? 'bg-amber-200 text-amber-900'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <span className="text-slate-900 font-medium block truncate">
                            {adv.label || adv.fullName}
                          </span>
                          <span className="text-slate-500 text-[11px] block truncate">
                            {adv.gucEmail}
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0 ml-2">
                        {isSelected && (
                          <div className="w-5 h-5 rounded-full flex items-center justify-center text-white bg-amber-700">
                            <Check size={12} strokeWidth={3} />
                          </div>
                        )}
                        {isCurrent && (
                          <span className="text-[10px] text-slate-400 italic">
                            Current advisor
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })
              )}
            </ul>
          </div>

          {/* Selected Advisor Confirmation Chip */}
          {selectedAdvisorEmail && (
            <div className="p-2.5 rounded-lg border border-amber-300 bg-amber-100/60 flex items-center justify-between text-xs transition text-amber-950 font-medium">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-semibold shrink-0">Selected Advisor:</span>
                <span className="truncate">
                  {activeAdvisors.find((a) => a.gucEmail === selectedAdvisorEmail)
                    ?.fullName || selectedAdvisorEmail}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAdvisorEmail('')}
                className="text-slate-500 hover:text-slate-700 p-0.5 shrink-0"
                title="Deselect advisor"
              >
                <X size={13} />
              </button>
            </div>
          )}
        </div>

        {/* Error Feedback Alert */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 p-3 text-rose-800 bg-rose-50 border border-rose-200 rounded-xl text-xs"
          >
            <AlertCircle size={15} className="mt-0.5 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {/* Modal Actions Footer */}
        <div className="action-dialog-footer">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="action-dialog-cancel"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading || !selectedAdvisorEmail.trim()}
            className="action-dialog-submit flex items-center gap-1.5"
          >
            {loading && <LoaderCircle size={14} className="animate-spin" />}
            {loading
              ? isReassign
                ? 'Reassigning...'
                : 'Assigning...'
              : isReassign
              ? 'Reassign Advisor'
              : 'Assign Advisor'}
          </button>
        </div>
      </form>
    </ActionDialog>
  );
}

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import './coordinator-advisor-workspace.css';
import { useStudentWorkflowRevision } from '../features/advising-directory/useStudentWorkflowRevision.js';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import AdvisorPageHeader from '../components/advising/AdvisorPageHeader.jsx';
import { Button } from "@/components/ui/button";
import { ChevronUp } from "lucide-react";
import { AdvisorManagementFormSkeleton } from "../components/Advisors/AdvisorManagementStates.jsx";
import { setAdvisorDraft } from "../components/Advisors/advisorDraftStore.js";
import { getPendingWork } from "../api/pendingWork.js";
import { getStudentDirectoryOptions } from "../api/students.js";

const AdvisorLookupForm = lazy(() =>
  import('../components/Advisors/AdvisorLookupForm.jsx').then(module => ({ default: module.AdvisorLookupForm }))
);
const RemoveAdvisorForm = lazy(() =>
  import('../components/Advisors/RemoveAdvisorForm.jsx').then(module => ({ default: module.RemoveAdvisorForm }))
);

export default function CoordinatorAdvisorManagementPage({ initialTask = 'add', initialExpanded = false }) {
  const workflowRevision = useStudentWorkflowRevision();
  const [params, setParams] = useSearchParams();
  const taskQuery = params.get('task') || params.get('advisorTask');
  const [advisorTask, setAdvisorTaskState] = useState(
    ['add', 'remove'].includes(taskQuery) ? taskQuery : initialTask
  );
  const [advisorFormExpanded, setAdvisorFormExpanded] = useState(
    initialExpanded || Boolean(taskQuery)
  );
  const advisorWorkspaceRef = useRef(null);
  const reduceMotion = useReducedMotion();

  const [advisorSearch, setAdvisorSearch] = useState('');
  const [advisorPrefillKey, setAdvisorPrefillKey] = useState(0);

  const [advisors, setAdvisors] = useState([]);
  const [advisorsLoading, setAdvisorsLoading] = useState(true);
  const [advisorsError, setAdvisorsError] = useState('');
  const [groups, setGroups] = useState(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (taskQuery && ['add', 'remove'].includes(taskQuery)) {
      setAdvisorTaskState(taskQuery);
      setAdvisorFormExpanded(true);
    }
  }, [taskQuery]);

  function setAdvisorTask(task) {
    setAdvisorFormExpanded(true);
    setAdvisorTaskState(task);
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set('task', task);
      next.delete('advisorTask');
      return next;
    });
  }

  function handleSelectAdvisorForAction(task, email) {
    if (task === 'remove') {
      setAdvisorDraft('remove', { gucEmail: email, error: '', advisor: null });
    } else if (task === 'add') {
      setAdvisorDraft('add', { gucEmail: email ?? '', advisor: null, error: '', success: '' });
    }
    setAdvisorPrefillKey((k) => k + 1);
    setAdvisorTask(task);
    requestAnimationFrame(() => {
      advisorWorkspaceRef.current?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start',
      });
      advisorWorkspaceRef.current?.focus({ preventScroll: true });
    });
  }

  useEffect(() => {
    const controller = new AbortController();

    async function loadData() {
      setAdvisorsLoading(true);
      setAdvisorsError('');

      try {
        const [dirOptions, pendingResult] = await Promise.all([
          getStudentDirectoryOptions({ signal: controller.signal }),
          getPendingWork({}, { signal: controller.signal }).catch(() => null),
        ]);

        if (controller.signal.aborted) return;

        const advisorList = dirOptions?.data?.advisors ?? dirOptions?.advisors ?? [];
        setAdvisors(advisorList);
        if (pendingResult?.groups) {
          setGroups(pendingResult.groups);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setAdvisorsError(
          err?.response?.data?.error?.message ?? err?.message ?? 'Unable to load advising committee data.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setAdvisorsLoading(false);
        }
      }
    }

    loadData();

    return () => controller.abort();
  }, [retryKey, workflowRevision]);

  const activeAdvisors = useMemo(() => {
    return advisors.filter((a) => a.advisorMembershipActive !== false);
  }, [advisors]);

  const activeAdvisorCount = activeAdvisors.length;

  const assignedStudentCount = useMemo(() => {
    if (!groups?.byAdvisor) return 0;
    return groups.byAdvisor
      .filter((g) => g.key !== 'unassigned')
      .reduce((sum, g) => sum + (g.studentCount || 0), 0);
  }, [groups]);

  const unassignedStudentCount = useMemo(() => {
    if (!groups?.byAdvisor) return 0;
    const unassigned = groups.byAdvisor.find((g) => g.key === 'unassigned');
    return unassigned?.studentCount ?? 0;
  }, [groups]);

  const filteredRoster = useMemo(() => {
    const q = advisorSearch.trim().toLowerCase();
    if (!q) return activeAdvisors;
    return activeAdvisors.filter((a) => {
      const name = a.label?.toLowerCase() || '';
      const email = (a.gucEmail || '').toLowerCase();
      return name.includes(q) || email.includes(q);
    });
  }, [activeAdvisors, advisorSearch]);

  return (
    <main className="coordinator-advisor-management space-y-6 guc-redesigned-directory [&_.guc-reference-advisor-copy_h1]:text-primary!">
      <AdvisorPageHeader
        eyebrow="COORDINATOR PORTAL"
        title="Advisor Management"
        description="Manage academic advisors, monitor committee caseloads, and adjust assignments."
      />

      {advisorsError && (
        <div className="coordinator-feedback rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 flex items-center justify-between" role="alert">
          <div>
            <strong className="block font-semibold">Advising committee data could not be loaded</strong>
            <span>{advisorsError}</span>
          </div>
          <Button variant="outline" size="sm" onClick={() => setRetryKey((k) => k + 1)}>
            Try Again
          </Button>
        </div>
      )}

      {/* TOP SECTION: ADVISOR MANAGEMENT WORKSPACE */}
      <section
        ref={advisorWorkspaceRef}
        tabIndex={-1}
        className="home-advisor-management overflow-hidden rounded-2xl border border-border bg-card shadow-xs"
        aria-label="Advisor management workspace"
      >
        <div className="home-advisor-toolbar flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
          <div>
            <h2 className="m-0 text-base font-bold text-slate-900">Advisor management</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Quickly provision new advisors or remove faculty from active advising duties.</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant={advisorFormExpanded && advisorTask === 'add' ? 'secondary' : 'outline'}
              size="sm"
              aria-controls="home-advisor-action-form"
              aria-expanded={advisorFormExpanded && advisorTask === 'add'}
              onClick={() => handleSelectAdvisorForAction('add', '')}
            >
              + Add Advisor
            </Button>
            <button
              type="button"
              onClick={() => handleSelectAdvisorForAction('remove', '')}
              className="px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition-colors"
              aria-controls="home-advisor-action-form"
              aria-expanded={advisorFormExpanded && advisorTask === 'remove'}
            >
              − Remove Advisor
            </button>
          </div>
        </div>
        <div className="grid gap-5 p-4 lg:grid-cols-2">
          <section aria-labelledby="home-committee-heading">
            <h3 id="home-committee-heading" className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Committee snapshot
            </h3>
            <dl className="grid grid-cols-3 gap-4">
              <div>
                <dt className="text-xs text-muted-foreground">Active advisors</dt>
                <dd className="mt-1 text-xl font-semibold">{advisorsLoading ? '—' : activeAdvisorCount}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Assigned students</dt>
                <dd className="mt-1 text-xl font-semibold">{advisorsLoading ? '—' : assignedStudentCount}</dd>
                <p className="mt-1 text-xs text-muted-foreground">
                  {activeAdvisorCount && !advisorsLoading ? `~${(assignedStudentCount / activeAdvisorCount).toFixed(1)} per advisor` : '—'}
                </p>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Unassigned advising students</dt>
                <dd className="mt-1 text-xl font-semibold">{advisorsLoading ? '—' : unassignedStudentCount}</dd>
              </div>
            </dl>
          </section>
          <section aria-labelledby="home-advisor-policy-heading" className="lg:border-l lg:border-border lg:pl-5">
            <h3 id="home-advisor-policy-heading" className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Coordinator policy
            </h3>
            <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-muted-foreground">
              <li>Advisors must be active academic staff holding an official <code>@guc.edu.eg</code> email.</li>
              <li>Adding an advisor grants them immediate access to review schedule petitions and view student graduation plans.</li>
              <li>When removing an advisor, any assigned students must be transferred to prevent workflow lockouts.</li>
            </ul>
          </section>
        </div>
        <AnimatePresence initial={false}>
          {advisorFormExpanded && (
            <motion.div
              key="advisor-action-form"
              id="home-advisor-action-form"
              className="border-t border-border"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
              style={{ overflow: 'hidden' }}
            >
              <div className="flex items-center justify-between gap-3 px-4 pt-4">
                <h3 className="text-sm font-semibold">{advisorTask === 'remove' ? 'Remove Advisor' : 'Add Advisor'}</h3>
                <button
                  type="button"
                  aria-label="Collapse advisor form"
                  aria-expanded={advisorFormExpanded}
                  aria-controls="home-advisor-action-form"
                  title="Collapse form"
                  className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  onClick={() => {
                    setAdvisorFormExpanded(false);
                    advisorWorkspaceRef.current?.focus({ preventScroll: true });
                  }}
                >
                  <ChevronUp size={20} aria-hidden="true" />
                </button>
              </div>
              <div className="advisor-management-content p-4">
                <Suspense fallback={<AdvisorManagementFormSkeleton />}>
                  {advisorTask === 'add' && <AdvisorLookupForm key={advisorPrefillKey} sideBySide />}
                  {advisorTask === 'remove' && <RemoveAdvisorForm key={advisorPrefillKey} />}
                </Suspense>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* BOTTOM SECTION: ACTIVE ADVISING COMMITTEE ROSTER */}
      <section className="grid min-w-0 gap-3" aria-label="Active Advising Committee Roster">
        {/* Header & Filter */}
        <div className="guc-directory-filter-panel flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <h3 className="font-bold text-slate-900 text-sm">Active Advising Committee Roster</h3>
            <p className="text-xs text-slate-500">Current faculty serving as academic advisors and their assigned student caseloads.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              aria-label="Search advisors by name or email"
              placeholder="Search advisor by name or email..."
              value={advisorSearch}
              onChange={(e) => setAdvisorSearch(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white min-w-[240px] focus:outline-none focus:ring-2 focus:ring-[#364B62]/20 focus:border-[#364B62]"
            />
            {advisorSearch && (
              <button
                type="button"
                onClick={() => setAdvisorSearch('')}
                className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-300 rounded-xl bg-white"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-hidden rounded-2xl border border-[#EADACD] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="p-3.5">Advisor Name</th>
                  <th className="p-3.5">GUC Email</th>
                  <th className="p-3.5">Assigned Students</th>
                  <th className="p-3.5">Outstanding Requests</th>
                  <th className="p-3.5">Committee Status</th>
                  <th className="p-3.5 text-right">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRoster.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      {advisorsLoading ? 'Loading advising committee roster...' : 'No advisors found matching your search.'}
                    </td>
                  </tr>
                ) : (
                  filteredRoster.map((advisorItem) => {
                    const advisorStats = groups?.byAdvisor?.find((g) => g.key === advisorItem.value);
                    const studentCount = advisorStats?.studentCount ?? 0;
                    const pendingRequests = advisorStats?.pendingRequestCount ?? 0;
                    const email = advisorItem.gucEmail || `${advisorItem.label.toLowerCase().replace(/[^a-z0-9]/g, '.')}@guc.edu.eg`;

                    return (
                      <tr key={advisorItem.value} className="hover:bg-slate-50 transition-colors">
                        <td className="p-3.5 font-bold text-slate-900">
                          {advisorItem.label}
                        </td>
                        <td className="p-3.5 font-mono text-slate-600">
                          {advisorItem.gucEmail || email}
                        </td>
                        <td className="p-3.5">
                          <span className="font-semibold text-slate-900">{studentCount} students</span>
                        </td>
                        <td className="p-3.5">
                          {pendingRequests > 0 ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF3D7] text-[#B45309] border border-amber-200">
                              {pendingRequests} pending
                            </span>
                          ) : (
                            <span className="text-slate-400">No pending</span>
                          )}
                        </td>
                        <td className="p-3.5">
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#EAF3ED] text-[#2D5A43] border border-emerald-200">
                            ● Active Advisor
                          </span>
                        </td>
                        <td className="p-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              aria-controls="home-advisor-action-form"
                              aria-expanded={advisorFormExpanded && advisorTask === 'add'}
                              onClick={() => handleSelectAdvisorForAction('add', advisorItem.gucEmail || email)}
                            >
                              + Add Advisor
                            </Button>
                            <button
                              type="button"
                              onClick={() => handleSelectAdvisorForAction('remove', advisorItem.gucEmail || email)}
                              className="px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition-colors"
                            >
                              − Remove Advisor
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Attached Footer */}
          <div className="p-3.5 border-t border-[#EADACD] bg-slate-50/70 flex items-center justify-between text-xs text-slate-500">
            <span>Showing {filteredRoster.length} of {activeAdvisorCount} active advisors</span>
            <span className="font-medium text-slate-600">All advisors synchronized with staff directory</span>
          </div>
        </div>
      </section>
    </main>
  );
}

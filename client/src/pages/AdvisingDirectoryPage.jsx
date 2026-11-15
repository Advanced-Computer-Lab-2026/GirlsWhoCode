import { useStudentWorkflowRevision } from '../features/advising-directory/useStudentWorkflowRevision.js';
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import AdvisorPageHeader from "@/components/advising/AdvisorPageHeader";
import {
  createDirectoryState,
  directoryReducer,
} from '../features/advising-directory/directoryState.js';

import {
  useCachedDirectoryResource,
  useDirectoryResource,
} from '../features/advising-directory/useDirectoryResource.js';

import {
  listAdvisingStudents,
  listMyAdvisorAttention,
  getAdvisingStudent,
  getAdvisingDirectoryOptions,
  toDirectoryView,
} from '../api/advisingStudents.js';

import { Button } from '@/components/ui/button';
import { AdvisingDirectory } from '../features/advising-directory/AdvisingDirectory.jsx';
import { useAuth } from '../context/useAuth.js';

const loadList = (key, signal) =>
  listAdvisingStudents(JSON.parse(key), { signal });

const loadDetails = (key, signal) =>
  getAdvisingStudent(key, { signal });

const loadOptions = (_key, signal) =>
  getAdvisingDirectoryOptions({ signal });

const loadAttention = (key, signal) =>
  listMyAdvisorAttention(Number(key), { signal });

export function AdvisingDirectoryPage() {
  const workflowRevision = useStudentWorkflowRevision();
  const [params] = useSearchParams();
  const { studentId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const sessionKey = user?.gucEmail ?? '';

  const [draft, setDraft] = useState(null);
  const [listRetry, setListRetry] = useState(0);
  const [detailRetry, setDetailRetry] = useState(0);
  const [optionsRetry, setOptionsRetry] = useState(0);
  const [attentionRetry, setAttentionRetry] = useState(0);
  const [attentionPage, setAttentionPage] = useState(1);
  const [optionsRequested, setOptionsRequested] = useState(false);

  const criteria = createDirectoryState().criteria;

  for (const key of Object.keys(criteria)) {
    if (params.has(key)) {
      criteria[key] = ['page', 'pageSize'].includes(key)
        ? Number(params.get(key))
        : params.get(key);
    }
  }

  // Display six students per page.
  criteria.pageSize = 6;

  const searchKey = params.toString();

  const state = {
    criteria,
    searchInput:
      draft?.key === searchKey
        ? draft.value
        : criteria.search,
    selectedStudentId: studentId ?? null,
  };

  const list = useDirectoryResource(
    loadList,
    studentId ? null : JSON.stringify(criteria),
    `${workflowRevision}:${listRetry}:${sessionKey}`
  );

  const detail = useDirectoryResource(
    loadDetails,
    studentId ?? null,
    `${workflowRevision}:${detailRetry}:${sessionKey}`
  );

  const options = useCachedDirectoryResource(
    loadOptions,
    studentId || !optionsRequested ? null : 'options',
    optionsRetry,
    { sessionKey, maxAge: 300_000 }
  );

  const attention = useDirectoryResource(
    loadAttention,
    studentId ? null : String(attentionPage),
    `${workflowRevision}:${attentionRetry}:${sessionKey}`
  );

  const active = studentId ? detail : list;

  const authError = [401, 403].includes(
    active.error?.response?.status
  )
    ? active.error
    : [401, 403].includes(
        options.error?.response?.status
      )
    ? options.error
    : null;


function dispatch(action) {
  const next = directoryReducer(state, action);

  // User is typing in the search bar
  if (action.type === 'searchEdited') {
    const value = action.value ?? '';

    // If the input is empty, clear the draft and
    // remove the applied search from the URL.
    if (value.trim() === '') {
      setDraft(null);

      const query = new URLSearchParams(params);
      query.delete('search');
      query.delete('page');

      const queryString = query.toString();

      navigate(
        `/advisor/students${queryString ? `?${queryString}` : ''}`,
        { replace: true }
      );

      return;
    }

    // Keep the typed text visible while typing
    setDraft({
      key: searchKey,
      value,
    });

    return;
  }

  // Apply search, filters, pagination, and other actions
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(next.criteria)) {
    if (value !== '') {
      query.set(key, String(value));
    }
  }

  const path = next.selectedStudentId
    ? `/advisor/students/${encodeURIComponent(
        next.selectedStudentId
      )}`
    : '/advisor/students';

  setDraft(null);

  navigate(`${path}?${query}`, {
    replace: ![
      'studentSelected',
      'returnedToDirectory',
    ].includes(action.type),
  });
}

// Live search: automatically apply after 300ms
useEffect(() => {
  if (!draft || draft.key !== searchKey) return;

  const timer = setTimeout(() => {
    dispatch({ type: 'searchApplied' });
  }, 300);

  return () => clearTimeout(timer);
}, [draft, searchKey]);



  const refreshList = () => setListRetry((value) => value + 1);
  const refreshDetails = () => setDetailRetry((value) => value + 1);
  const refreshOptions = () => setOptionsRetry((value) => value + 1);
  const refreshAttention = () => setAttentionRetry((value) => value + 1);
  const refreshAccess = () => {
    if (studentId) refreshDetails();
    else refreshList();
    if (optionsRequested) refreshOptions();
  };

  return (
    <div className={studentId ? undefined : "advisor-directory-page guc-redesigned-directory guc-attention-page"}>
      {!studentId && (
  <AdvisorPageHeader
    description="See who needs a decision, follow each schedule, and open student details."
  />
)}

      {authError ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 p-6 space-y-3"
        >
          <h2 className="text-lg font-semibold text-destructive">
            {authError.response?.status === 401
              ? 'Please sign in'
              : 'Advisor access required'}
          </h2>

          <p className="text-sm text-muted-foreground">
            {authError.response?.data?.error?.message ||
              'This account cannot access the advising directory.'}
          </p>

          <Button type="button" onClick={refreshAccess}>
            Check access again
          </Button>
        </div>
      ) : (
        <>
          <AdvisingDirectory
              state={state}
              dispatch={dispatch}
              optionsStatus={options.status}
              onRequestOptions={() => setOptionsRequested(true)}
              onRetryOptions={refreshOptions}
              options={
                options.status === 'success'
                  ? {
                      advisorId:
                        options.value.data.advisors,
                      major:
                        options.value.data.majors,
                      advisingReason:
                        options.value.data.advisingReasons,
                      workflowStatus:
                        options.value.data.scheduleStatuses,
                      pendingRequestType:
                        options.value.data.pendingRequestTypes,
                    }
                  : {}
              }
              results={{
                status: list.status,
                students:
                  list.value?.data.map(toDirectoryView) ?? [],
                meta: list.value?.meta,
              }}
              attention={{
                status: attention.status,
                students: attention.status === 'success'
                  ? attention.value.data.map(toDirectoryView)
                  : [],
                meta: attention.status === 'success'
                  ? attention.value.meta : undefined,
              }}
              attentionPage={attentionPage}
              onAttentionPageChange={setAttentionPage}
              onRetryAttention={refreshAttention}
              details={{
                status: detail.status,
                studentId,
                student: detail.value
                  ? toDirectoryView(detail.value.data)
                  : null,
              }}
              onRetryList={refreshList}
              onRetryDetails={refreshDetails}
          />
        </>
      )}
    </div>
  );
}
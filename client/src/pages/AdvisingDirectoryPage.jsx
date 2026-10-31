

import { useState, lazy, Suspense } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
    createDirectoryState,
    directoryReducer,
} from '../features/advising-directory/directoryState.js';
import {
    useDirectoryResource,
} from '../features/advising-directory/useDirectoryResource.js';
import {
    listAdvisingStudents,
    getAdvisingStudent,
    getAdvisingDirectoryOptions,
    toDirectoryView,
} from '../api/advisingStudents.js';
import { Button } from '@/components/ui/button';
import PageLoadingFallback from '@/components/shared/PageLoadingFallback.jsx';
import { Users, TrendingUp } from 'lucide-react';
const AdvisingDirectory = lazy(() =>
    import('../features/advising-directory/AdvisingDirectory.jsx').then(
        (module) => ({
            default: module.AdvisingDirectory,
        })
    )
);

const loadList = (key, signal) =>
    listAdvisingStudents(JSON.parse(key), { signal });

const loadDetails = (key, signal) =>
    getAdvisingStudent(key, { signal });

const loadOptions = (_key, signal) =>
    getAdvisingDirectoryOptions({ signal });

export function AdvisingDirectoryPage() {
    const [params] = useSearchParams();
    const { studentId } = useParams();
    const navigate = useNavigate();

    const [draft, setDraft] = useState(null);
    const [retry, setRetry] = useState(0);

    const criteria = createDirectoryState().criteria;

for (const key of Object.keys(criteria)) {
    if (params.has(key)) {
        criteria[key] = ['page', 'pageSize'].includes(key)
            ? Number(params.get(key))
            : params.get(key);
    }
}

// Always request 6 students per page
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
        retry
    );

    const detail = useDirectoryResource(
        loadDetails,
        studentId ?? null,
        retry
    );

    const options = useDirectoryResource(
        loadOptions,
        studentId ? null : 'options',
        retry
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

        if (action.type === 'searchEdited') {
            setDraft({
                key: searchKey,
                value: next.searchInput,
            });
            return;
        }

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

    const refresh = () =>
        setRetry((value) => value + 1);

    return (
        <div className="advisor-directory-page space-y-6">
            
{!studentId && (
    <div className="advisor-page-header">
        <div className="advisor-page-heading">
            <p className="advisor-page-eyebrow">
                GUC ACADEMIC SCHEDULING
            </p>

            <h1>Advising Students</h1>

            <p>
                Search, filter, and review academic advising
                student records and progress.
            </p>
        </div>

        <div className="advisor-header-summary">
            <div className="advisor-header-summary-icon">
                <Users size={22} strokeWidth={1.8} />
            </div>

            <div className="advisor-header-summary-count">
                <span>Total Students</span>
                <strong>
                    {list.value?.meta?.total ?? '—'}
                </strong>
            </div>
        </div>
    </div>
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

                    <Button type="button" onClick={refresh}>
                        Check access again
                    </Button>
                </div>
            ) : (
                <>
                    {!studentId && options.status === 'error' && (
                        <div
                            role="alert"
                            className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 space-y-2"
                        >
                            <p className="text-sm font-medium text-destructive">
                                Filter options could not be loaded.
                            </p>

                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={refresh}
                            >
                                Retry
                            </Button>
                        </div>
                    )}

                    <Suspense fallback={<PageLoadingFallback />}>
                        <AdvisingDirectory
                            state={state}
                            dispatch={dispatch}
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
                                    list.value?.data.map(
                                        toDirectoryView
                                    ) ?? [],
                                meta: list.value?.meta,
                            }}
                            details={{
                                status: detail.status,
                                studentId,
                                student: detail.value
                                    ? toDirectoryView(
                                          detail.value.data
                                      )
                                    : null,
                            }}
                            onRetryList={refresh}
                            onRetryDetails={refresh}
                        />
                    </Suspense>
                </>
            )}
        </div>
    );
}

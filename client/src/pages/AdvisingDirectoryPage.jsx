import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AdvisingDirectory } from '../features/advising-directory/AdvisingDirectory.jsx';
import { createDirectoryState, directoryReducer } from '../features/advising-directory/directoryState.js';
import { useDirectoryResource } from '../features/advising-directory/useDirectoryResource.js';
import {
    listAdvisingStudents,
    getAdvisingStudent,
    getAdvisingDirectoryOptions,
    getAcademicHistory,
    getTranscript,
    toDirectoryView,
} from '../api/advisingStudents.js';
import { Button } from '@/components/ui/button';

const loadList = (key, signal) => listAdvisingStudents(JSON.parse(key), { signal });
const loadDetails = (key, signal) => getAdvisingStudent(key, { signal });
const loadOptions = (_key, signal) => getAdvisingDirectoryOptions({ signal });
const loadHistory = (key, signal) => getAcademicHistory(key, { signal });
// Transcript key is JSON: { studentId, academicYear }
const loadTranscript = (key, signal) => {
    const { studentId, academicYear } = JSON.parse(key);
    return getTranscript(studentId, academicYear, { signal });
};

export function AdvisingDirectoryPage() {
    const [params] = useSearchParams();
    const { studentId } = useParams();
    const navigate = useNavigate();
    const [draft, setDraft] = useState(null);
    const [retry, setRetry] = useState(0);
    // Transcript year selection — local to the detail view
    const [selectedYear, setSelectedYear] = useState(null);

    const criteria = createDirectoryState().criteria;
    for (const key of Object.keys(criteria)) {
        if (params.has(key)) criteria[key] = ['page', 'pageSize'].includes(key) ? Number(params.get(key)) : params.get(key);
    }
    const searchKey = params.toString();
    const state = { criteria, searchInput: draft?.key === searchKey ? draft.value : criteria.search, selectedStudentId: studentId ?? null };

    const list = useDirectoryResource(loadList, studentId ? null : JSON.stringify(criteria), retry);
    const detail = useDirectoryResource(loadDetails, studentId ?? null, retry);
    const options = useDirectoryResource(loadOptions, studentId ? null : 'options', retry);
    const history = useDirectoryResource(loadHistory, studentId ?? null, retry);
    // Only fire transcript request when a year is selected
    const transcriptKey = studentId && selectedYear
        ? JSON.stringify({ studentId, academicYear: selectedYear })
        : null;
    const transcript = useDirectoryResource(loadTranscript, transcriptKey, retry);

    const active = studentId ? detail : list;
    const authError = [401, 403].includes(active.error?.response?.status) ? active.error :
        [401, 403].includes(options.error?.response?.status) ? options.error : null;

    function dispatch(action) {
        const next = directoryReducer(state, action);
        if (action.type === 'searchEdited') {
            setDraft({ key: searchKey, value: next.searchInput });
            return;
        }
        // Reset transcript selection when leaving a detail view
        if (action.type === 'returnedToDirectory' || action.type === 'studentSelected') {
            setSelectedYear(null);
        }
        const query = new URLSearchParams();
        for (const [key, value] of Object.entries(next.criteria)) {
            if (value !== '') query.set(key, String(value));
        }
        const path = next.selectedStudentId
            ? `/advisor/students/${encodeURIComponent(next.selectedStudentId)}`
            : '/advisor/students';
        setDraft(null);
        navigate(`${path}?${query}`, { replace: !['studentSelected', 'returnedToDirectory'].includes(action.type) });
    }

    const refresh = () => setRetry((value) => value + 1);

    // Collect available years from the history response so the year picker
    // is populated as soon as history loads, before a year is selected.
    const availableYears = history.status === 'success'
        ? (transcript.status === 'success'
            ? transcript.value.data.availableYears
            : deriveAvailableYearsFromHistory(history.value?.data))
        : transcript.status === 'success'
            ? transcript.value.data.availableYears
            : [];

    return (
        <main className="mx-auto max-w-7xl space-y-5 p-4 text-foreground sm:p-8">
            <Link to="/login" className="text-sm underline">Back to sign in</Link>
            {authError ? (
                <div role="alert" className="space-y-3">
                    <h1 className="text-2xl font-semibold">
                        {authError.response.status === 401 ? 'Please sign in' : 'Advisor access required'}
                    </h1>
                    <p>{authError.response.data?.error?.message || 'This account cannot access the advising directory.'}</p>
                    <Button type="button" onClick={refresh}>Check access again</Button>
                </div>
            ) : (
                <>
                    {!studentId && options.status === 'error' && (
                        <div role="alert">
                            <p>Filter options could not be loaded.</p>
                            <Button type="button" onClick={refresh}>Retry</Button>
                        </div>
                    )}
                    {!studentId && (
                        <p className="text-sm text-muted-foreground">Pending-request filtering is not available yet.</p>
                    )}
                    <AdvisingDirectory
                        state={state}
                        dispatch={dispatch}
                        options={options.status === 'success' ? {
                            advisorId: options.value.data.advisors,
                            major: options.value.data.majors,
                            advisingReason: options.value.data.advisingReasons,
                            workflowStatus: options.value.data.scheduleStatuses,
                        } : {}}
                        results={{
                            status: list.status,
                            students: list.value?.data.map(toDirectoryView) ?? [],
                            meta: list.value?.meta,
                        }}
                        details={{
                            status: detail.status,
                            studentId,
                            student: detail.value ? toDirectoryView(detail.value.data) : null,
                        }}
                        academicHistory={{
                            status: history.status,
                            data: history.value?.data ?? null,
                            error: history.status === 'error',
                        }}
                        transcriptProps={{
                            availableYears,
                            selectedYear,
                            onSelectYear: setSelectedYear,
                            transcript: transcript.value?.data ?? null,
                            loading: transcript.status === 'loading',
                            error: transcript.status === 'error',
                            onRetry: refresh,
                        }}
                        onRetryList={refresh}
                        onRetryDetails={refresh}
                        onRetryHistory={refresh}
                    />
                </>
            )}
        </main>
    );
}

// Extract available academic years from course records in the history payload
// so the transcript year picker can be shown before a year is explicitly loaded.
function deriveAvailableYearsFromHistory(historyData) {
    if (!historyData) return [];
    const years = new Set();
    for (const course of historyData.completedCourses ?? []) {
        if (course.term?.academicYear) years.add(course.term.academicYear);
    }
    return [...years].sort();
}

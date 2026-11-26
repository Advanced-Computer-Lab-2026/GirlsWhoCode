import { useCallback, useEffect, useRef, useState } from 'react';
import { getEstimatedViewportPageSize } from '../shared/useViewportPageSize.js';
import {
    getStudentDirectoryOptions,
    listStudents,
} from '../../api/students.js';

const defaultCriteria = {
    search: '',
    sort: 'student-number',
    studentType: '',
    advisorId: '',
    major: '',
    currentSemester: '',
    academicStanding: '',
    workflowStatus: '',
    blockingStep: '',
    accountStatus: '',
    page: 1,
    pageSize: 7,
};

export function useStudentDirectory({ active, locationKey, workflowRevision, criteria: urlCriteria }) {
    const [localCriteria, setCriteria] = useState(() => ({ ...defaultCriteria, pageSize: getEstimatedViewportPageSize(68) }));
    const criteria = urlCriteria ?? localCriteria;
    const previousSearch = useRef(criteria.search);
    const previousCriteria = useRef(null);
    const [resolvedCriteria, setResolvedCriteria] = useState(null);
    const [listRetry, setListRetry] = useState(0);
    const [optionsRetry, setOptionsRetry] = useState(0);
    const [students, setStudents] = useState([]);
    const [meta, setMeta] = useState({
        page: 1,
        pageSize: 7,
        total: 0,
        totalPages: 0,
    });

    // Preserve loaded rows only when the viewport size changes, not when filters change.
    const resizing = Boolean(resolvedCriteria && resolvedCriteria.pageSize !== criteria.pageSize
        && Object.keys(criteria).every(key => key === 'page' || key === 'pageSize' || criteria[key] === resolvedCriteria[key]));

    const [status, setStatus] = useState('loading');
    const [error, setError] = useState('');
    const [options, setOptions] = useState({
        studentTypes: [],
        majors: [],
        semesters: [],
        academicStandings: [],
        workflowStatuses: [],
        blockingSteps: [],
        accountStatuses: [],
        advisors: [],
    });

    const [optionsStatus, setOptionsStatus] = useState('loading');
    const [optionsError, setOptionsError] = useState('');

    useEffect(() => {
        if (!active) return;

        const controller = new AbortController();

        async function loadOptions() {
            setOptionsStatus('loading');
            setOptionsError('');

            try {
                const result = await getStudentDirectoryOptions({
                    signal: controller.signal,
                });

                if (controller.signal.aborted) return;

                setOptions(result.data);
                setOptionsStatus('success');
            } catch (requestError) {
                if (controller.signal.aborted || requestError?.code === 'ERR_CANCELED') {
                    return;
                }

                setOptionsError(
                    requestError?.response?.data?.error?.message ?? requestError?.message ??
                        'Unable to load student filter options.'
                );

                setOptionsStatus('error');
            }
        }

        loadOptions();

        return () => {
            controller.abort();
        };
    }, [active, locationKey, workflowRevision, optionsRetry]);

    useEffect(() => {
        if (!active) return;

        const controller = new AbortController();
        const criteriaChanged = previousCriteria.current !== criteria;
        previousCriteria.current = criteria;

        async function loadStudents() {
            // A background workflow refresh must not remove the focused row.
            setStatus(current => current === 'success' && (resizing || (urlCriteria && !criteriaChanged)) ? current : 'loading');
            setError('');

            try {
                const result = await listStudents(criteria, {
                    signal: controller.signal,
                });

                if (controller.signal.aborted) return;

                setStudents(result.data);
                setMeta(result.meta);
                setResolvedCriteria(criteria);
                setStatus('success');
            } catch (requestError) {
                if (controller.signal.aborted || requestError?.code === 'ERR_CANCELED') {
                    return;
                }

                setStudents([]);
                setResolvedCriteria(criteria);
                setError(
                    requestError?.response?.data?.error?.message ?? requestError?.message ??
                        'Unable to load students.'
                );
                setStatus('error');
            }
        }

        const searchChanged = previousSearch.current !== criteria.search;
        previousSearch.current = criteria.search;
        // Abort the old request immediately, then debounce only edited searches.
        const timer = setTimeout(loadStudents, urlCriteria && searchChanged ? 250 : 0);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [active, criteria, locationKey, workflowRevision, listRetry, urlCriteria]);

    const updateCriterion = useCallback((name, value) => {
        setCriteria((current) => ({
            ...current,
            [name]: value,
            page: name === 'page' ? value : 1,
        }));
    }, []);

    function resetFilters() {
        setCriteria(current => ({ ...defaultCriteria, pageSize: current.pageSize }));
    }

    return {
        criteria,
        students,
        meta,
        status: resizing && status === 'success' ? 'success' : urlCriteria && resolvedCriteria !== criteria ? 'loading' : status,
        resizing: resizing && status === 'success',
        error,

        options,
        optionsStatus,
        optionsError,

        updateCriterion,
        resetFilters,
        retryStudents: () => setListRetry((value) => value + 1),
        retryOptions: () => setOptionsRetry((value) => value + 1),
    };
}

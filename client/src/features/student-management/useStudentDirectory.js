import { useEffect, useState } from 'react';
import {
    getStudentDirectoryOptions,
    listStudents,
} from '../../api/students.js';

const defaultCriteria = {
    search: '',
    studentType: '',
    advisorId: '',
    major: '',
    currentSemester: '',
    academicStanding: '',
    workflowStatus: '',
    blockingStep: '',
    accountStatus: '',
    page: 1,
    pageSize: 20,
};

export function useStudentDirectory({ active, locationKey }) {
    const [focusRevision, setFocusRevision] = useState(0);
    const [criteria, setCriteria] = useState(defaultCriteria);
    const [students, setStudents] = useState([]);
    const [meta, setMeta] = useState({
        page: 1,
        pageSize: 20,
        total: 0,
        totalPages: 0,
    });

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

        function refreshOnFocus() {
            if (document.visibilityState === 'visible') {
                setFocusRevision((revision) => revision + 1);
            }
        }

        window.addEventListener('focus', refreshOnFocus);
        return () => window.removeEventListener('focus', refreshOnFocus);
    }, [active]);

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
                    requestError?.message ??
                        'Unable to load student filter options.'
                );

                setOptionsStatus('error');
            }
        }

        loadOptions();

        return () => {
            controller.abort();
        };
    }, [active, locationKey, focusRevision]);

    useEffect(() => {
        if (!active) return;

        const controller = new AbortController();

        async function loadStudents() {
            setStatus('loading');
            setError('');

            try {
                const result = await listStudents(criteria, {
                    signal: controller.signal,
                });

                if (controller.signal.aborted) return;

                setStudents(result.data);
                setMeta(result.meta);
                setStatus('success');
            } catch (requestError) {
                if (controller.signal.aborted || requestError?.code === 'ERR_CANCELED') {
                    return;
                }

                setStudents([]);
                setError(
                    requestError?.message ??
                        'Unable to load students.'
                );
                setStatus('error');
            }
        }

        loadStudents();

        return () => {
            controller.abort();
        };
    }, [active, criteria, locationKey, focusRevision]);

    function updateCriterion(name, value) {
        setCriteria((current) => ({
            ...current,
            [name]: value,
            page: name === 'page' ? value : 1,
        }));
    }

    function resetFilters() {
        setCriteria(defaultCriteria);
    }

    return {
        criteria,
        students,
        meta,
        status,
        error,

        options,
        optionsStatus,
        optionsError,

        updateCriterion,
        resetFilters,
    };
}

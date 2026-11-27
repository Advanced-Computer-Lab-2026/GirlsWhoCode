import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { DAY_NAMES as DAYS } from '@/lib/weekdays';
import { useEffect, useMemo, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { BookOpen, Check, ChevronDown, Info, LoaderCircle, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import AnimatedStepper from '@/components/smoothui/animated-stepper';
import { ReorderableList } from '@/components/arc/reorderable-list/reorderable-list';
import './student-preferences-planner.css';
import api from '../lib/api.js';
import { Button } from '../components/ui/button.jsx';
import FilterResetEmptyState from '@/components/shared/FilterResetEmptyState';
import { SkeletonLine } from '../features/student-scheduling/SchedulingContentSkeleton.jsx';
import { useAuth } from '../context/useAuth';
import { getStudentPreferences, updateStudentPreferences } from '../api/studentFeatures.js';
import { preferencesFormSchema } from '../features/student-scheduling/preferencesSchema.js';
import { useAcademicTerms } from '../features/student-scheduling/useAcademicTerms.js';

const CATEGORIES = [
    ['PREFERRED_DAYS', 'Preferred days'],
    ['AVOIDED_DAYS', 'Days to avoid'],
    ['PREFERRED_TIME_RANGES', 'Preferred times'],
    ['AVOIDED_TIME_RANGES', 'Times to avoid'],
    ['PREFERRED_GROUPS', 'Preferred groups'],
    ['DESIRED_DAYS_OFF', 'Days off'],
];



const blankPreferences = () => ({
    preferredDays: [],
    avoidedDays: [],
    preferredTimeRanges: [],
    avoidedTimeRanges: [],
    preferredGroups: [],
    desiredDaysOff: [],
    priorityOrder: CATEGORIES.map(([value]) => value),
    note: '',
});

function minutesToClock(value) {
    return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

function clockToMinutes(value) {
    const [hour, minute] = value.split(':').map(Number);
    return hour * 60 + minute;
}

function cairoDate(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(date);
    const part = (type) => parts.find((item) => item.type === type)?.value;
    return `${part('year')}-${part('month')}-${part('day')}`;
}

function preferenceError(error) {
    return error.response?.data?.error?.message || 'Your preferences could not be loaded.';
}

function mapSavedPreferences(preferences) {
    if (!preferences) return blankPreferences();
    return {
        preferredDays: preferences.preferredDays ?? [],
        avoidedDays: preferences.avoidedDays ?? [],
        preferredTimeRanges: (preferences.preferredTimeRanges ?? []).map((range) => ({
            startTime: minutesToClock(range.startTime),
            endTime: minutesToClock(range.endTime),
        })),
        avoidedTimeRanges: (preferences.avoidedTimeRanges ?? []).map((range) => ({
            startTime: minutesToClock(range.startTime),
            endTime: minutesToClock(range.endTime),
        })),
        preferredGroups: (preferences.preferredGroups ?? []).map((group) => ({
            courseOfferingId: String(group.courseOfferingId),
            groupNumber: group.groupNumber,
        })),
        desiredDaysOff: preferences.desiredDaysOff ?? [],
        priorityOrder: (preferences.priorityOrder ?? []).length
            ? preferences.priorityOrder
            : CATEGORIES.map(([value]) => value),
        note: preferences.note ?? '',
    };
}

function FieldError({ children }) {
    return children ? <p role="alert" className="text-sm text-destructive">{children}</p> : null;
}

// Loaded term-bar geometry while terms are unknown: the select keeps the width of a
// term label and the status row reserves the pill and deadline, so the toolbar wraps
// exactly as it does once loaded.
const LOADING_TERM_SELECT_STYLE = { width: '11.8rem' };
function TermStatusPlaceholder() {
    return <>
        <SkeletonLine width="8.6rem" height={21} style={{ borderRadius: 9999 }} />
        <SkeletonLine width="9.4rem" height={14} />
    </>;
}

// The loaded toolbar while the profile loads: same heading and term picker (disabled,
// as it is while terms load), so the planner below does not move.
function PreferencesToolbarSkeleton() {
    return (
        <header className="sp-toolbar">
            <h1>Scheduling preferences</h1>
            <div className="sp-term-bar" aria-hidden="true">
                <div className="sp-term-picker">
                    <label>Academic term</label>
                    <select disabled tabIndex={-1} style={LOADING_TERM_SELECT_STYLE}><option /></select>
                </div>
                <div className="sp-term-status"><TermStatusPlaceholder /></div>
            </div>
        </header>
    );
}

// Static step list, shared by the planner and its loading skeleton.
const PREFERENCE_STEPS = [
    { title: 'Your week', detail: 'Days you prefer, avoid or want off' },
    { title: 'Your hours', detail: 'Preferred and avoided time ranges' },
    { title: 'Course groups', detail: 'Groups you would like to join' },
    { title: 'What matters most', detail: 'Rank your priorities' },
    { title: 'Review & submit', detail: 'Check and send your preferences' },
];
// .sp-planner centres itself with auto margins; inside the loading grid that would shrink it,
// so the skeleton planner takes the full row like the loaded one.
const LOADING_PLANNER_STYLE = { width: '100%' };
// A placeholder box one text line tall, so recap chips keep the loaded height.
const TEXT_LINE_BOX = { display: 'flex', alignItems: 'center', height: '1lh' };
const PREFERENCES_GUIDANCE_NOTE = 'Preferences guide your advisor; they do not guarantee a particular schedule.';

function PreferencesPlannerSkeleton({ initial = false }) {
    return (
        <div className="sp-loading" role="status" aria-live="polite" aria-label="Loading scheduling preferences" aria-busy="true">
            <span className="sr-only">Loading scheduling preferences…</span>
            {initial && <div className="sp-loading-term" aria-hidden="true"><SkeletonLine width="min(270px, 48%)" height={27}/><SkeletonLine width="min(260px, 45%)" height={40}/></div>}
            {/* The loaded planner's first step with the shared stepper (read-only) and the
                real section classes, so it lines up at every width. Choices are placeholders. */}
            <div className="sp-planner" style={LOADING_PLANNER_STYLE} aria-hidden="true" inert>
                <nav className="sp-navigation sp-upstream-stepper">
                    <AnimatedStepper variant="vertical" currentStep={0}
                        steps={PREFERENCE_STEPS.map((item) => ({ label: item.title, description: item.detail }))} />
                    <div className="sp-navigation-note"><Info size={16}/><span>{PREFERENCES_GUIDANCE_NOTE}</span></div>
                </nav>
                <div className="sp-workspace">
                    <div className="sp-stage-content">
                        <fieldset disabled className="sp-edit-fields">
                            <section className="sp-section">
                                <div className="sp-section-intro"><h3>Which days work for you?</h3><p>You can select multiple preferences for each day.</p></div>
                                <div className="sp-week-table">
                                    <div className="sp-week-row sp-week-row-head"><span>Day</span><span>Prefer</span><span>Avoid</span><span>Day off</span></div>
                                    {DAYS.map((day) => (
                                        <div className="sp-week-row" key={day}>
                                            <strong>{day}</strong>
                                            {[0, 1, 2].map((choice) => (
                                                <span key={choice} className="sp-week-choice"><SkeletonLine width={20} height={20} style={{ borderRadius: '50%' }} /></span>
                                            ))}
                                        </div>
                                    ))}
                                </div>
                                <div className="sp-week-recap">{[0, 1, 2].map((item) => <span key={item}><span style={TEXT_LINE_BOX}><SkeletonLine width="3.4rem" height={12} /></span></span>)}</div>
                            </section>
                        </fieldset>
                    </div>
                    <footer className="sp-workspace-footer">
                        <Button type="button" variant="outline" disabled tabIndex={-1}>Back</Button>
                        <span className="sp-footer-status" />
                        <Button type="button" disabled tabIndex={-1}>Continue</Button>
                    </footer>
                </div>
            </div>
        </div>
    );
}

function ReviewNote({ note, error, registration, readOnly }) {
    const [expanded, setExpanded] = useState(Boolean(note || error));
    const open = expanded || Boolean(error);
    return <div className="sp-review-note">
        <Button type="button" variant="outline" className="sp-review-note-toggle" aria-expanded={open} aria-controls="sp-review-note-content" onClick={() => setExpanded(!open)} disabled={Boolean(error)}>{note ? 'Note for your advisor' : 'Add a note for your advisor (optional)'}<ChevronDown size={16} className={open ? 'sp-note-chevron-open' : ''} /></Button>
        <div id="sp-review-note-content" hidden={!open}>
            <label htmlFor="preference-note" className="sr-only">Optional note for your advisor</label>
            <textarea id="preference-note" {...registration} rows={3} maxLength={2000} readOnly={readOnly} placeholder="Anything else your advisor should consider?" />
            <FieldError>{error}</FieldError>
            <p className="sp-note-help">{note.length} / 2,000 characters</p>
        </div>
        {!open && note && <p className="sp-review-note-preview">{note}</p>}
    </div>;
}

function PreferencesSaved({ term, readOnly, onEdit, reducedMotion }) {
    const headingRef = useRef(null);
    useEffect(() => {
        headingRef.current?.focus();
    }, []);

    return (
        <section className="sp-saved-content flex flex-col items-center justify-center gap-5 px-6 py-12 text-center" aria-labelledby="preferences-saved-title">
            <motion.div className="flex size-24 items-center justify-center rounded-full bg-[var(--guc-preference-success-halo)]" initial={reducedMotion ? false : { scale: .55, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 240, damping: 18 }} aria-hidden="true">
                <div className="flex size-20 items-center justify-center rounded-full bg-[var(--guc-preference-success-ring)]">
                    <div className="flex size-14 items-center justify-center rounded-full bg-[var(--guc-preference-success-solid)] text-[var(--guc-preference-on-solid)]">
                        <svg viewBox="0 0 32 32" width="36" height="36" fill="none">
                            <motion.path d="M7 16l6 6L25 10" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" initial={reducedMotion ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: reducedMotion ? 0 : .45, delay: reducedMotion ? 0 : .15 }} />
                        </svg>
                    </div>
                </div>
            </motion.div>
            <div className="space-y-3">
                <h2 ref={headingRef} tabIndex={-1} id="preferences-saved-title" className="text-3xl font-bold tracking-tight text-foreground">Preferences saved!</h2>
                <p className="mx-auto max-w-md text-base leading-relaxed text-muted-foreground">Your advisor can now view your preferences for {term.academicYear} · {term.season}.</p>
            </div>
            <Button type="button" variant="outline" onClick={onEdit}>{readOnly ? 'View saved preferences' : 'Edit preferences'}</Button>
        </section>
    );
}

export function StudentPreferencesPage() {
    const { loading: authLoading, isAuthenticated } = useAuth();
    const [profileState, setProfileState] = useState({ status: 'loading', profile: null, error: '' });
    const { status: termsStatus, terms, error: termsError } = useAcademicTerms();
    const [termId, setTermId] = useState('');
    const [pendingTermId, setPendingTermId] = useState(null);
    const [retry, setRetry] = useState(0);
    const [readState, setReadState] = useState({ status: 'idle', requestKey: '', result: null, error: '' });
    const [saveError, setSaveError] = useState('');
    const [success, setSuccess] = useState('');
    const [activeStep, setActiveStep] = useState(0);
    const saveLock = useRef(false);
    const reducedMotion = useReducedMotion();

    const {
        control, getValues, handleSubmit, register, reset, setValue,
        formState: { errors, isSubmitting, isDirty },
    } = useForm({
        resolver: zodResolver(preferencesFormSchema),
        defaultValues: blankPreferences(),
    });

    const preferredRanges = useFieldArray({ control, name: 'preferredTimeRanges' });
    const avoidedRanges = useFieldArray({ control, name: 'avoidedTimeRanges' });
    const preferredDays = useWatch({ control, name: 'preferredDays' }) ?? [];
    const avoidedDays = useWatch({ control, name: 'avoidedDays' }) ?? [];
    const desiredDaysOff = useWatch({ control, name: 'desiredDaysOff' }) ?? [];
    const preferredGroups = useWatch({ control, name: 'preferredGroups' }) ?? [];
    const priorityOrder = useWatch({ control, name: 'priorityOrder' }) ?? [];
    const note = useWatch({ control, name: 'note' }) ?? '';
    const preferredTimes = useWatch({ control, name: 'preferredTimeRanges' }) ?? [];
    const avoidedTimes = useWatch({ control, name: 'avoidedTimeRanges' }) ?? [];
    const duplicateRanges = [preferredTimes, avoidedTimes].some((ranges) => {
        const keys = ranges.filter((range) => range.startTime && range.endTime).map((range) => `${range.startTime}:${range.endTime}`);
        return new Set(keys).size !== keys.length;
    });
    const overlappingTimes = preferredTimes.some((preferred) => avoidedTimes.some((avoided) =>
        preferred.startTime && preferred.endTime && avoided.startTime && avoided.endTime &&
        preferred.startTime < preferred.endTime && avoided.startTime < avoided.endTime &&
        preferred.startTime < avoided.endTime && avoided.startTime < preferred.endTime
    ));

    useEffect(() => {
        if (authLoading || !isAuthenticated) return undefined;
        const controller = new AbortController();

        api.get('/profile/me', { signal: controller.signal })
            .then((response) => {
                if (!controller.signal.aborted) {
                    setProfileState({ status: 'success', profile: response.data.data, error: '' });
                }
            })
            .catch((error) => {
                if (!controller.signal.aborted) {
                    setProfileState({ status: 'error', profile: null, error: preferenceError(error) });
                }
            });

        return () => controller.abort();
    }, [authLoading, isAuthenticated]);

    const profile = profileState.profile;
    const studentId = profile?.studentId;
    const actor = profile?.role === 'STUDENT' && profile?.studentType === 'ADVISING'
        ? 'advising_student'
        : null;

    const selectedTermId = termId || String(terms[0]?._id ?? '');

    useEffect(() => {
        if (!studentId || !selectedTermId) return undefined;
        const controller = new AbortController();
        const requestKey = `${studentId}:${selectedTermId}:${retry}`;

        getStudentPreferences(studentId, selectedTermId, { signal: controller.signal })
            .then((response) => {
                if (controller.signal.aborted) return;
                setReadState({ status: 'success', requestKey, result: response.data, error: '' });
                reset(mapSavedPreferences(response.data.preferences));
                setActiveStep(0);
                setSaveError('');
                setSuccess('');
            })
            .catch((error) => {
                if (!controller.signal.aborted) {
                    setReadState({
                        status: 'error',
                        requestKey,
                        result: null,
                        error: preferenceError(error),
                    });
                }
            });

        return () => controller.abort();
    }, [studentId, selectedTermId, retry, reset]);

    const selectedTerm = useMemo(
        () => terms.find((term) => String(term._id) === selectedTermId) ?? null,
        [terms, selectedTermId]
    );

    const requestKey = `${studentId ?? ''}:${selectedTermId}:${retry}`;
    const visibleReadState = readState.requestKey === requestKey
        ? readState
        : { ...readState, status: selectedTermId ? 'loading' : 'idle' };

    const deadlineOpen = selectedTerm?.advisingDeadline
        ? cairoDate() <= String(selectedTerm.advisingDeadline).slice(0, 10)
        : false;

    function toggleDay(field, dayValue) {
        const current = getValues(field);
        const next = current.includes(dayValue)
            ? current.filter((value) => value !== dayValue)
            : [...current, dayValue].sort((a, b) => a - b);

        setValue(field, next, { shouldDirty: true, shouldValidate: true });
    }

    function toggleGroup(group) {
        const key = `${group.courseOfferingId}:${group.groupNumber}`;
        const current = getValues('preferredGroups');

        const next = current.some(
            (item) => `${item.courseOfferingId}:${item.groupNumber}` === key
        )
            ? current.filter(
                (item) => `${item.courseOfferingId}:${item.groupNumber}` !== key
            )
            : [...current, {
                courseOfferingId: group.courseOfferingId,
                groupNumber: group.groupNumber,
            }];

        setValue('preferredGroups', next, { shouldDirty: true, shouldValidate: true });
    }


    const steps = PREFERENCE_STEPS;

    function goToStep(nextStep) {
        if (isSubmitting || saveLock.current || !Number.isInteger(nextStep) || nextStep < 0 || nextStep >= steps.length) return;
        setActiveStep(nextStep);
        setSuccess('');
    }

    function handleInvalid(errorsByField) {
        const firstInvalid = [
            ['preferredDays', 'avoidedDays', 'desiredDaysOff'],
            ['preferredTimeRanges', 'avoidedTimeRanges'],
            ['preferredGroups'],
            ['priorityOrder'],
            ['note'],
        ].findIndex((fields) => fields.some((field) => errorsByField[field]));
        if (firstInvalid >= 0) setActiveStep(firstInvalid);
        setSaveError('Please correct the highlighted fields before submitting.');
    }

    function changeTerm(nextTermId) {
        if (isSubmitting || saveLock.current || nextTermId === selectedTermId) return;
        if (isDirty) {
            setPendingTermId(nextTermId);
            return;
        }
        setTermId(nextTermId);
    }

    async function submitExplicitly() {
        if (activeStep !== 4 || !deadlineOpen || isSubmitting || saveLock.current || success) return;
        saveLock.current = true;
        try {
            await handleSubmit(savePreferences, handleInvalid)();
        } finally {
            saveLock.current = false;
        }
    }

    async function savePreferences(formValues) {
        setSaveError('');
        setSuccess('');

        const body = {
            termId: selectedTermId,
            preferredDays: formValues.preferredDays,
            avoidedDays: formValues.avoidedDays,
            preferredTimeRanges: formValues.preferredTimeRanges.map((range) => ({
                startTime: clockToMinutes(range.startTime),
                endTime: clockToMinutes(range.endTime),
            })),
            avoidedTimeRanges: formValues.avoidedTimeRanges.map((range) => ({
                startTime: clockToMinutes(range.startTime),
                endTime: clockToMinutes(range.endTime),
            })),
            preferredGroups: formValues.preferredGroups,
            desiredDaysOff: formValues.desiredDaysOff,
            priorityOrder: formValues.priorityOrder,
            note: formValues.note.trim() || null,
        };

        try {
            const result = await updateStudentPreferences(studentId, body);
            setReadState((current) => ({
                ...current,
                status: 'success',
                result: {
                    ...current.result,
                    preferences: result.data.preferences,
                },
            }));
            reset(formValues);
            setSuccess('Your preferences have been saved.');
        } catch (error) {
            const status = error.response?.status;
            const failure = error.response?.data?.error;
            const details = Array.isArray(failure?.details)
                ? failure.details.map(({ field, message }) => {
                    const label = String(field || '').replace(/^body\./, '');
                    return `${label ? `${label}: ` : ''}${message || 'Invalid value'}`;
                }).join('; ')
                : '';
            let message;
            if (status === 401) {
                message = 'Your session has expired. Keep this tab open and sign in again in another tab before retrying.';
            } else if (failure?.code === 'CSRF_INVALID') {
                message = 'Your session could not be verified. Keep your changes open, sign in again in another tab, and retry.';
            } else if (status >= 500) {
                message = `The server could not complete the save (HTTP ${status}). Check the server log before retrying.`;
            } else if (failure?.message) {
                message = failure.message;
            } else if (status) {
                message = `The save request returned HTTP ${status}. Check the request in the browser Network panel.`;
            } else if (error.request) {
                message = 'No response was received. Check your connection and whether the API server is running. Verify the saved record before retrying.';
            } else {
                message = 'The application could not confirm the save. Check the browser console and the saved record before retrying.';
            }
            setSaveError([message, details, 'Your edits are still on this page.'].filter(Boolean).join(' '));
            console.error('Scheduling preferences save failed', {
                status,
                code: failure?.code || error.code,
                message: error.message,
                details: failure?.details,
            });
        }
    }

    if (authLoading || (isAuthenticated && profileState.status === 'loading')) {
        return <main className="sp-page"><PreferencesToolbarSkeleton /><PreferencesPlannerSkeleton /></main>;
    }

    if (!isAuthenticated) {
        return <main className="mx-auto max-w-5xl p-6" role="alert">Please sign in with an active student account to manage preferences.</main>;
    }

    if (profileState.status === 'error') {
        return <main className="mx-auto max-w-5xl p-6" role="alert">{profileState.error}</main>;
    }

    if (actor !== 'advising_student' || !studentId) {
        return <main className="mx-auto max-w-5xl p-6" role="alert">Scheduling preferences are available to Advising Students.</main>;
    }

    const readOnly = !deadlineOpen;
    const summary = [
        { field: 'preferredDays', label: 'Preferred days', days: preferredDays },
        { field: 'avoidedDays', label: 'Days to avoid', days: avoidedDays },
        { field: 'desiredDaysOff', label: 'Desired days off', days: desiredDaysOff },
    ];
    const timeFields = [
        { field: 'preferredTimeRanges', title: 'Preferred time ranges', collection: preferredRanges, description: 'Times you would like your classes scheduled.' },
        { field: 'avoidedTimeRanges', title: 'Times to avoid', collection: avoidedRanges, description: 'Times you would rather not attend.' },
    ];
    const groupLabels = preferredGroups.map((selected) => {
        const match = visibleReadState.result?.availableGroups?.find((group) => String(group.courseOfferingId) === String(selected.courseOfferingId) && group.groupNumber === selected.groupNumber);
        return match ? `${match.courseCode} · Group ${match.groupNumber}` : `Group ${selected.groupNumber} (course offering ${selected.courseOfferingId})`;
    });
    const reviewFields = {
        PREFERRED_DAYS: { values: preferredDays.map(day => DAYS[day - 1] ?? String(day)), step: 0, tone: 'preferredDays' },
        AVOIDED_DAYS: { values: avoidedDays.map(day => DAYS[day - 1] ?? String(day)), step: 0, tone: 'avoidedDays' },
        DESIRED_DAYS_OFF: { values: desiredDaysOff.map(day => DAYS[day - 1] ?? String(day)), step: 0, tone: 'desiredDaysOff' },
        PREFERRED_TIME_RANGES: { values: preferredTimes.map(range => `${range.startTime || 'Not set'} – ${range.endTime || 'Not set'}`), step: 1, tone: 'preferredDays' },
        AVOIDED_TIME_RANGES: { values: avoidedTimes.map(range => `${range.startTime || 'Not set'} – ${range.endTime || 'Not set'}`), step: 1, tone: 'avoidedDays' },
        PREFERRED_GROUPS: { values: groupLabels, step: 2, tone: 'groups' },
    };
    // Render every preference even if an older record omits a rank; do not alter the submitted order.
    const reviewOrder = [...new Set([...priorityOrder, ...CATEGORIES.map(([category]) => category)])];

    return (
        <main className="sp-page text-foreground">
            <AlertDialog open={pendingTermId !== null} onOpenChange={(open) => { if (!open) setPendingTermId(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Discard unsaved preferences?</AlertDialogTitle>
                        <AlertDialogDescription>Switching academic terms will discard your unsaved changes for this term. Your previously saved preferences will not change.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel type="button">Keep editing</AlertDialogCancel>
                        <AlertDialogAction type="button" variant="destructive" disabled={isSubmitting} onClick={() => {
                            if (pendingTermId === null || isSubmitting) return;
                            setTermId(pendingTermId);
                            setPendingTermId(null);
                        }}>Discard changes</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <header className="sp-toolbar">
                <h1>Scheduling preferences</h1>
                <div className="sp-term-bar" aria-label="Academic term and deadline">
                <div className="sp-term-picker">
                    <label htmlFor="preferences-term">Academic term</label>
                    <select id="preferences-term" value={selectedTermId} onChange={(event) => changeTerm(event.target.value)} disabled={termsStatus !== 'success' || isSubmitting} style={termsStatus === 'loading' ? LOADING_TERM_SELECT_STYLE : undefined}>
                        {terms.map((term) => <option key={term._id} value={term._id}>{term.academicYear} · {term.season}</option>)}
                    </select>
                </div>
                <div className="sp-term-status">
                    {termsStatus === 'loading' && <span aria-hidden="true" style={{ display: 'contents' }}><TermStatusPlaceholder /></span>}
                    {selectedTerm && (
                        <>
                            <span className={`sp-status-pill ${deadlineOpen ? 'sp-status-open' : 'sp-status-closed'}`}>
                                {deadlineOpen ? 'Accepting preferences' : 'View only · deadline passed'}
                            </span>
                            <span className="sp-date">Deadline: {selectedTerm.advisingDeadline ? String(selectedTerm.advisingDeadline).slice(0, 10) : 'Unavailable'} (Cairo)</span>
                        </>
                    )}
                </div>
                </div>
            </header>

            {termsStatus === 'loading' && <PreferencesPlannerSkeleton />}
            {termsStatus === 'error' && <p role="alert" className="sp-error">{termsError}</p>}
            {termsStatus === 'success' && !terms.length && <p className="sp-empty">No academic terms are available yet.</p>}
            {termsStatus !== 'loading' && visibleReadState.status === 'loading' && <PreferencesPlannerSkeleton />}
            {visibleReadState.status === 'error' && (
                <section role="alert" className="sp-empty sp-error">
                    <p>{visibleReadState.error}</p>
                    <Button type="button" variant="outline" onClick={() => setRetry((value) => value + 1)}><RefreshCw size={16} /> Try again</Button>
                </section>
            )}

            {visibleReadState.status === 'success' && selectedTerm && (
                <div className="sp-planner">
                    <nav className="sp-navigation sp-upstream-stepper" aria-label="Preference setup steps">
                        <AnimatedStepper
                            variant="vertical"
                            allowClickNavigation={!isSubmitting && !success}
                            currentStep={success ? steps.length : activeStep}
                            onStepChange={goToStep}
                            steps={steps.map((item) => ({ label: item.title, description: item.detail }))}
                        />
                        <div className="sp-navigation-note"><Info size={16}/><span>{PREFERENCES_GUIDANCE_NOTE}</span></div>
                    </nav>

                    <form className={`sp-workspace ${success ? 'sp-workspace-saved' : ''}`} onSubmit={(event) => event.preventDefault()} noValidate>
                        <AnimatePresence mode="wait" initial={false}>
                        {success ? (
                            <motion.div className="sp-stage-content sp-stage-saved" key={`${selectedTermId}:saved`} initial={reducedMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : .25 }}>
                                <PreferencesSaved term={selectedTerm} readOnly={readOnly} reducedMotion={reducedMotion} onEdit={() => goToStep(0)} />
                            </motion.div>
                        ) : (
                        <motion.div className="sp-stage-content" key={`${selectedTermId}:${activeStep}`} initial={reducedMotion ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }} transition={{ duration: reducedMotion ? 0 : .22 }}>
                        <fieldset disabled={readOnly || isSubmitting} className="sp-edit-fields">
                            {activeStep === 0 && (
                                <section className="sp-section" aria-labelledby="sp-week-title">
                                    <div className="sp-section-intro"><h3 id="sp-week-title">Which days work for you?</h3><p>You can select multiple preferences for each day.</p></div>
                                    <div className="sp-week-table" role="group" aria-label="Weekly day preferences">
                                        <div className="sp-week-row sp-week-row-head" aria-hidden="true"><span>Day</span><span>Prefer</span><span>Avoid</span><span>Day off</span></div>
                                        {DAYS.map((day, dayIndex) => {
                                            const dayNumber = dayIndex + 1;
                                            return (
                                                <div className="sp-week-row" key={day}>
                                                    <strong>{day}</strong>
                                                    {[
                                                        ['preferredDays', preferredDays, 'sp-prefer'],
                                                        ['avoidedDays', avoidedDays, 'sp-avoid'],
                                                        ['desiredDaysOff', desiredDaysOff, 'sp-off'],
                                                    ].map(([field, selected, kind]) => (
                                                        <button key={field} type="button" className={`sp-week-choice ${kind} ${selected.includes(dayNumber) ? 'is-selected' : ''}`} aria-pressed={selected.includes(dayNumber)} aria-label={`${day}: ${field === 'preferredDays' ? 'preferred' : field === 'avoidedDays' ? 'avoid' : 'day off'}`} onClick={() => toggleDay(field, dayNumber)}>
                                                            {selected.includes(dayNumber) ? <Check size={17} /> : <span className="sp-choice-ring" />}
                                                        </button>
                                                    ))}
                                                </div>
                                            );
                                        })}
                                    </div>
                                    <div className="sp-week-recap"><span>{preferredDays.length} preferred</span><span>{avoidedDays.length} to avoid</span><span>{desiredDaysOff.length} days off</span></div>
                                    {summary.map(({ field }) => <FieldError key={field}>{errors[field]?.message}</FieldError>)}
                                </section>
                            )}

                            {activeStep === 1 && (
                                <section className="sp-section" aria-label="Time preferences">
                                    <div className="sp-section-intro"><h3>Choose your hours</h3><p>Time ranges apply to every day of the week.</p></div>
                                    {duplicateRanges && <p className="sp-conflict" role="status"><Info size={16} /> A time range appears more than once. Review your hours if this was unintentional.</p>}
                                    {overlappingTimes && <p className="sp-conflict" role="status"><Info size={16} /> Some preferred and avoided hours overlap. Check that this reflects what you want.</p>}
                                    <div className="sp-time-columns">
                                    {timeFields.map(({ field, title, collection }) => (
                                        <div key={field} className="sp-range-group">
                                            <div className="sp-range-heading"><div><h4>{title}</h4></div></div>
                                            {collection.fields.length === 0 && <p className="sp-range-empty">No ranges selected.</p>}
                                            {collection.fields.map((range, index) => (
                                                <div key={range.id} className="sp-range-row">
                                                    <label>From <input type="time" {...register(`${field}.${index}.startTime`)} required /></label>
                                                    <label>To <input type="time" {...register(`${field}.${index}.endTime`)} required /></label>
                                                    <Button type="button" size="icon" variant="outline" aria-label={`Remove ${title.toLowerCase()} range ${index + 1}`} onClick={() => collection.remove(index)}><Trash2 size={16} /></Button>
                                                    <div className="sp-range-errors"><FieldError>{errors[field]?.[index]?.startTime?.message}</FieldError><FieldError>{errors[field]?.[index]?.endTime?.message}</FieldError></div>
                                                </div>
                                            ))}
                                            <Button type="button" variant="outline" className="sp-add-range" onClick={() => collection.append({ startTime: '08:00', endTime: '10:00' })}><Plus size={16} /> Add time range</Button>
                                            <FieldError>{errors[field]?.message}</FieldError>
                                        </div>
                                    ))}
                                    </div>
                                </section>
                            )}

                            {activeStep === 2 && (
                                <section className={`sp-section ${!visibleReadState.result.availableGroups.length ? "sp-section-empty" : ""}`} aria-labelledby="sp-groups-title">
                                    <div className="sp-section-intro"><h3 id="sp-groups-title">Preferred course groups</h3></div>
                                    {!visibleReadState.result.availableGroups.length ? (
                                        <motion.div className="sp-group-empty-content" initial={reducedMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reducedMotion ? 0 : .24 }}>
                                            <FilterResetEmptyState
                                                icon={BookOpen}
                                                title="No course groups available"
                                                description="There are no selectable groups for this term. You can continue without choosing a group."
                                                className="sp-group-empty-shared"
                                            />
                                        </motion.div>
                                    ) : (
                                        <div className="sp-groups-list">{visibleReadState.result.availableGroups.map((group) => {
                                            const key = `${group.courseOfferingId}:${group.groupNumber}`;
                                            const selected = preferredGroups.some((item) => `${item.courseOfferingId}:${item.groupNumber}` === key);
                                            return <label className={`sp-group-choice ${selected ? 'is-selected' : ''}`} key={key}><input type="checkbox" checked={selected} onChange={() => toggleGroup(group)} /><span><strong>{group.courseCode} · Group {group.groupNumber}</strong><small>{group.courseName || 'Course group'}</small></span>{selected && <Check size={17} />}</label>;
                                        })}</div>
                                    )}
                                    <FieldError>{errors.preferredGroups?.message}</FieldError>
                                </section>
                            )}

                            {activeStep === 3 && (
                                <section className="sp-section">
                                    <div className="sp-section-intro"><h3>Rank your preferences</h3><p>Drag to reorder, with the most important at the top.</p></div>
                                    <div className={`sp-arc-list ${readOnly || isSubmitting ? 'sp-arc-readonly' : ''}`} aria-label="Preference priorities">
                                        <ReorderableList
                                            label="Scheduling priorities, most important first"
                                            items={priorityOrder.map((category) => ({
                                                id: category,
                                                title: CATEGORIES.find(([value]) => value === category)?.[1] ?? category,
                                            }))}
                                            onReorder={(items) => {
                                                if (readOnly || isSubmitting) return;
                                                setValue('priorityOrder', items.map((item) => item.id), { shouldDirty: true, shouldValidate: true });
                                            }}
                                        />
                                    </div>
                                    <FieldError>{errors.priorityOrder?.message}</FieldError>
                                </section>
                            )}

                            {activeStep === 4 && (
                                <section className="sp-section">
                                    <div className="sp-section-intro"><h3>Review your preferences</h3></div>
                                    {duplicateRanges && <p className="sp-conflict" role="status"><Info size={16} /> A time range appears more than once. Review your hours if this was unintentional.</p>}
                                    {overlappingTimes && <p className="sp-conflict"><Info size={16} /> Some preferred and avoided hours overlap. You can edit your hours before submitting.</p>}
                                    <div className="sp-review-ranked-head">
                                        <p>Preferences in priority order</p>
                                        <Button variant="outline" size="sm" type="button" onClick={() => goToStep(3)}>Edit priorities</Button>
                                    </div>
                                    <ol className="sp-ranked-summary" aria-label="Preferences in priority order">
                                        {reviewOrder.map(category => {
                                            const field = reviewFields[category];
                                            const title = CATEGORIES.find(([value]) => value === category)?.[1] ?? category;
                                            const rank = priorityOrder.indexOf(category);
                                            return <li key={category} className="sp-ranked-row">
                                                <span className="sp-ranked-number" aria-label={rank < 0 ? 'Not ranked' : `Priority ${rank + 1}`}>{rank < 0 ? '–' : rank + 1}</span>
                                                <h4>{title}</h4>
                                                <div className="sp-ranked-values">
                                                    {field?.values.length ? field.values.map((value, index) => <span className={`sp-ranked-value ${field.tone}`} key={index}>{value}</span>) : <span className="sp-ranked-empty">No preference selected</span>}
                                                </div>
                                                {field && <Button type="button" variant="outline" size="sm" aria-label={`Edit ${title.toLowerCase()}`} onClick={() => goToStep(field.step)}>Edit</Button>}
                                            </li>;
                                        })}
                                    </ol>
                                    <ReviewNote note={note} error={errors.note?.message} registration={register('note')} readOnly={readOnly} />
                                </section>
                            )}
                        </fieldset>
                        </motion.div>
                        )}
                        </AnimatePresence>

                        {!deadlineOpen && <p role="status" className="sp-deadline-notice"><ShieldCheck size={18} /> This term's advising deadline has passed. Your saved preferences are available to view, but cannot be edited.</p>}
                        {saveError && <p role="alert" className="sp-error">{saveError}</p>}


                        {!success && <footer className="sp-workspace-footer">
                            <Button type="button" variant="outline" disabled={activeStep === 0 || isSubmitting} onClick={() => goToStep(Math.max(0, activeStep - 1))}>Back</Button>
                            <span className="sp-footer-status" role="status">{isDirty ? "Unsaved changes" : ""}</span>
                            {activeStep < steps.length - 1 ? (
                                <Button key="continue" type="button" disabled={isSubmitting} onClick={() => goToStep(activeStep + 1)}>{activeStep === 2 && !visibleReadState.result.availableGroups.length ? 'Skip this step' : activeStep === 3 ? 'Review preferences' : 'Continue'}</Button>
                            ) : (
                                <Button key="explicit-submit" type="button" onClick={submitExplicitly} disabled={readOnly || isSubmitting} aria-busy={isSubmitting}>
                                    {isSubmitting ? <><motion.span className="inline-flex" animate={reducedMotion ? {} : { rotate: 360 }} transition={{ duration: .85, repeat: Infinity, ease: 'linear' }} aria-hidden="true"><LoaderCircle size={19} /></motion.span><span role="status">Saving preferences…</span></> : <>{visibleReadState.result.preferences ? 'Update preferences' : 'Submit preferences'}</>}
                                </Button>
                            )}
                        </footer>}
                    </form>
                </div>
            )}
        </main>
    );
}

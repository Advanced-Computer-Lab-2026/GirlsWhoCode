import { useEffect, useMemo, useState } from 'react';
import api from '../lib/api.js';
import { zodResolver } from '@hookform/resolvers/zod';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { Button } from '../components/ui/button.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { getStudentPreferences, updateStudentPreferences } from '../api/studentFeatures.js';
import { StudentFeatureNavigation } from '../features/student-scheduling/StudentFeatureNavigation.jsx';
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
const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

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
        priorityOrder: (preferences.priorityOrder ?? []).length ? preferences.priorityOrder : CATEGORIES.map(([value]) => value),
        note: preferences.note ?? '',
    };
}

function FieldError({ children }) {
    if (!children) return null;
    return <p role="alert" className="text-sm text-destructive">{children}</p>;
}

export function StudentPreferencesPage() {
    const { loading: authLoading, isAuthenticated } = useAuth();
    const [profileState, setProfileState] = useState({ status: 'loading', profile: null, error: '' });
    useEffect(() => {
        if (authLoading || !isAuthenticated) return undefined;
        const controller = new AbortController();
        api.get('/profile/me', { signal: controller.signal })
            .then((response) => {
                if (!controller.signal.aborted) setProfileState({ status: 'success', profile: response.data.data, error: '' });
            })
            .catch((error) => {
                if (!controller.signal.aborted) setProfileState({ status: 'error', profile: null, error: preferenceError(error) });
            });
        return () => controller.abort();
    }, [authLoading, isAuthenticated]);
    const profile = profileState.profile;
    const studentId = profile?.studentId;
    const actor = profile?.role === 'STUDENT' && profile?.studentType === 'ADVISING'
        ? 'advising_student' : null;
    const { status: termsStatus, terms, error: termsError } = useAcademicTerms();
    const [termId, setTermId] = useState('');
    const [readState, setReadState] = useState({ status: 'idle', requestKey: '', result: null, error: '' });
    const [retry, setRetry] = useState(0);
    const [saveError, setSaveError] = useState('');
    const [success, setSuccess] = useState('');
    const {
        control,
        getValues,
        handleSubmit,
        register,
        reset,
        setValue,
        formState: { errors, isSubmitting },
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
                setSaveError('');
                setSuccess('');
            })
            .catch((error) => {
                if (!controller.signal.aborted) setReadState({ status: 'error', requestKey, result: null, error: preferenceError(error) });
            });
        return () => controller.abort();
    }, [studentId, selectedTermId, retry, reset]);

    const selectedTerm = useMemo(() => terms.find((term) => String(term._id) === selectedTermId) ?? null, [terms, selectedTermId]);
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
        const next = current.some((item) => `${item.courseOfferingId}:${item.groupNumber}` === key)
            ? current.filter((item) => `${item.courseOfferingId}:${item.groupNumber}` !== key)
            : [...current, { courseOfferingId: group.courseOfferingId, groupNumber: group.groupNumber }];
        setValue('preferredGroups', next, { shouldDirty: true, shouldValidate: true });
    }

    function movePriority(index, delta) {
        const destination = index + delta;
        const current = getValues('priorityOrder');
        if (destination < 0 || destination >= current.length) return;
        const next = [...current];
        [next[index], next[destination]] = [next[destination], next[index]];
        setValue('priorityOrder', next, { shouldDirty: true, shouldValidate: true });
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
            setReadState((current) => ({ ...current, status: 'success', result: { ...current.result, preferences: result.data.preferences } }));
            setSuccess('Your preferences have been saved.');
        } catch (error) {
            setSaveError(error.response?.data?.error?.message || 'Your preferences could not be saved.');
        }
    }

    if (authLoading || (isAuthenticated && profileState.status === 'loading')) return <main className="mx-auto max-w-5xl p-6" role="status">Checking your session…</main>;
    if (!isAuthenticated) return <main className="mx-auto max-w-5xl p-6" role="alert">Please sign in with an active student account to manage preferences.</main>;
    if (profileState.status === 'error') return <main className="mx-auto max-w-5xl p-6" role="alert">{profileState.error}</main>;
    if (actor !== 'advising_student' || !studentId) return <main className="mx-auto max-w-5xl p-6" role="alert">Scheduling preferences are available to Advising Students.</main>;

    return (
        <main className="mx-auto max-w-5xl space-y-6 p-4 text-foreground sm:p-8">
            <header className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Advising Student portal</p>
                <h1 className="text-3xl font-semibold tracking-tight">Scheduling preferences</h1>
                <p className="max-w-3xl text-muted-foreground">Preferences are optional. Your Advisor may follow them when feasible, but academic and scheduling requirements always take priority.</p>
            </header>
            <StudentFeatureNavigation actor={actor} />

            <div className="max-w-md space-y-2">
                <label htmlFor="preferences-term" className="text-sm font-medium">Academic term</label>
                <select id="preferences-term" value={selectedTermId} onChange={(event) => setTermId(event.target.value)} disabled={termsStatus !== 'success'} className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    {terms.map((term) => <option key={term._id} value={term._id}>{term.academicYear} · {term.season}</option>)}
                </select>
            </div>
            {termsStatus === 'loading' && <p role="status">Loading academic terms…</p>}
            {termsStatus === 'error' && <p role="alert" className="text-destructive">{termsError}</p>}
            {termsStatus === 'success' && !terms.length && <p className="rounded-lg border border-border p-5 text-muted-foreground">No academic terms are available yet.</p>}
            {visibleReadState.status === 'loading' && <p role="status">Loading your saved preferences…</p>}
            {visibleReadState.status === 'error' && (
                <section role="alert" className="space-y-3 rounded-lg border border-destructive/30 p-5">
                    <p>{visibleReadState.error}</p>
                    <Button type="button" variant="outline" onClick={() => setRetry((value) => value + 1)}>Try again</Button>
                </section>
            )}
            {visibleReadState.status === 'success' && selectedTerm && (
                <form onSubmit={handleSubmit(savePreferences)} noValidate className="space-y-6">
                    <div className="rounded-lg border border-border bg-muted/20 p-4 text-sm">
                        <p>Advising deadline: <strong>{selectedTerm.advisingDeadline}</strong></p>
                        {!deadlineOpen && <p className="mt-1 text-destructive">The deadline has passed. You can still view these preferences, but cannot change them.</p>}
                        {visibleReadState.result.preferences?.updatedAt && <p className="mt-1 text-muted-foreground">Last updated {new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(visibleReadState.result.preferences.updatedAt))}</p>}
                    </div>

                    <fieldset disabled={!deadlineOpen || isSubmitting} className="space-y-6 disabled:opacity-70">
                        {[
                            ['preferredDays', 'Preferred days', preferredDays],
                            ['avoidedDays', 'Days to avoid', avoidedDays],
                            ['desiredDaysOff', 'Days you would like off', desiredDaysOff],
                        ].map(([field, title, selectedDays]) => (
                            <fieldset key={field} className="space-y-3 rounded-lg border border-border p-4">
                                <legend className="px-1 font-semibold">{title}</legend>
                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                    {DAYS.map((day, index) => (
                                        <label key={day} className="flex items-center gap-2 text-sm">
                                            <input type="checkbox" checked={selectedDays.includes(index + 1)} onChange={() => toggleDay(field, index + 1)} />
                                            {day}
                                        </label>
                                    ))}
                                </div>
                                <FieldError>{errors[field]?.message}</FieldError>
                            </fieldset>
                        ))}

                        {[
                            ['preferredTimeRanges', 'Preferred time ranges', preferredRanges],
                            ['avoidedTimeRanges', 'Time ranges to avoid', avoidedRanges],
                        ].map(([field, title, rangeFields]) => (
                            <fieldset key={field} className="space-y-3 rounded-lg border border-border p-4">
                                <legend className="px-1 font-semibold">{title}</legend>
                                {rangeFields.fields.map((range, index) => (
                                    <div key={range.id} className="space-y-2 rounded-md border border-border/60 p-3">
                                        <div className="flex flex-wrap items-end gap-3">
                                            <label className="space-y-1 text-sm">Start time<input type="time" {...register(`${field}.${index}.startTime`)} required className="block rounded-md border border-border bg-background px-3 py-2" /></label>
                                            <label className="space-y-1 text-sm">End time<input type="time" {...register(`${field}.${index}.endTime`)} required className="block rounded-md border border-border bg-background px-3 py-2" /></label>
                                            <Button type="button" variant="outline" onClick={() => rangeFields.remove(index)}>Remove range</Button>
                                        </div>
                                        <FieldError>{errors[field]?.[index]?.startTime?.message}</FieldError>
                                        <FieldError>{errors[field]?.[index]?.endTime?.message}</FieldError>
                                    </div>
                                ))}
                                <Button type="button" variant="outline" onClick={() => rangeFields.append({ startTime: '08:00', endTime: '10:00' })}>Add time range</Button>
                            </fieldset>
                        ))}

                        <fieldset className="space-y-3 rounded-lg border border-border p-4">
                            <legend className="px-1 font-semibold">Preferred course groups</legend>
                            {!visibleReadState.result.availableGroups.length && <p className="text-sm text-muted-foreground">No course groups are listed for this term. You can leave this preference empty.</p>}
                            <div className="grid gap-2 sm:grid-cols-2">
                                {visibleReadState.result.availableGroups.map((group) => {
                                    const key = `${group.courseOfferingId}:${group.groupNumber}`;
                                    const selected = preferredGroups.some((item) => `${item.courseOfferingId}:${item.groupNumber}` === key);
                                    return (
                                        <label key={key} className="flex items-center gap-2 rounded-md border border-border p-3 text-sm">
                                            <input type="checkbox" checked={selected} onChange={() => toggleGroup(group)} />
                                            <span>{group.courseCode} · Group {group.groupNumber}</span>
                                        </label>
                                    );
                                })}
                            </div>
                        </fieldset>

                        <fieldset className="space-y-3 rounded-lg border border-border p-4">
                            <legend className="px-1 font-semibold">Priority order</legend>
                            <p className="text-sm text-muted-foreground">Move the most important preference to the top.</p>
                            <ol className="space-y-2">
                                {priorityOrder.map((category, index) => (
                                    <li key={category} className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2">
                                        <span className="text-sm">{index + 1}. {CATEGORIES.find(([value]) => value === category)?.[1] ?? category}</span>
                                        <span className="flex gap-2">
                                            <Button type="button" variant="outline" disabled={index === 0} aria-label={`Move ${category} earlier`} onClick={() => movePriority(index, -1)}>↑</Button>
                                            <Button type="button" variant="outline" disabled={index === priorityOrder.length - 1} aria-label={`Move ${category} later`} onClick={() => movePriority(index, 1)}>↓</Button>
                                        </span>
                                    </li>
                                ))}
                            </ol>
                            <FieldError>{errors.priorityOrder?.message}</FieldError>
                        </fieldset>

                        <div className="space-y-2">
                            <label htmlFor="preference-note" className="text-sm font-medium">Optional note</label>
                            <textarea id="preference-note" {...register('note')} rows={4} className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                        </div>
                    </fieldset>

                    {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
                    {success && <p role="status" className="text-sm">{success}</p>}
                    <Button type="submit" disabled={!deadlineOpen || isSubmitting}>
                        {isSubmitting ? 'Saving preferences…' : visibleReadState.result.preferences ? 'Update preferences' : 'Submit preferences'}
                    </Button>
                </form>
            )}
        </main>
    );
}

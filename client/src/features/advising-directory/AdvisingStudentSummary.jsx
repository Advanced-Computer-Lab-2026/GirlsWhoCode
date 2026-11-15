import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { getAdvisingCreditHours } from '../../api/studentFeatures.js';
import { StudentDetails, StudentDetailsSkeleton } from '../student-management/StudentDetails.jsx';
import { useAcademicTerms } from '../student-scheduling/useAcademicTerms.js';
import { displayStatus } from './presentation.js';
import { StudentBreadcrumbs } from './StudentBreadcrumbs.jsx';

function AdvisingStudentDetails({ student, role }) {
    const { status: termsStatus, terms } = useAcademicTerms();
    const [creditHours, setCreditHours] = useState(null);
    const { id, bachelorProjectEligibility, creditHourAllowance } = student;
    const canReadCreditHours = role === 'advisor' || role === 'coordinator';

    useEffect(() => {
        if (!canReadCreditHours || !id || !terms.length) return;

        const controller = new AbortController();

        Promise.allSettled(
            terms.map((term) => getAdvisingCreditHours(id, term._id, { signal: controller.signal }))
        ).then((results) => {
            if (controller.signal.aborted) return;

            // Remaining hours are only shown when exactly one draft identifies the term.
            const drafts = results.flatMap((result) =>
                result.status === 'fulfilled' && result.value?.scheduleState === 'DRAFT'
                    ? [result.value]
                    : []
            );
            setCreditHours({ terms, summary: drafts.length === 1 ? drafts[0] : null });
        });

        return () => controller.abort();
    }, [canReadCreditHours, id, terms]);

    const loadingHours = termsStatus === 'loading' ||
        (terms.length > 0 && creditHours?.terms !== terms);
    const remainingHours = creditHours?.summary?.remainingHours;
    const advisingFields = [
        ...(canReadCreditHours ? [{
            label: 'Available credit hours',
            value: loadingHours ? 'Loading…' : remainingHours == null ? 'Unavailable' : `${remainingHours} hours`,
            note: creditHourAllowance?.probation ? '25% probation reduction · No increase allowed' : null,
        }] : []),
        {
            label: 'Bachelor-project eligibility',
            value: bachelorProjectEligibility?.eligible == null
                ? 'Cannot determine'
                : bachelorProjectEligibility.eligible ? 'Eligible' : 'Not eligible',
            note: bachelorProjectEligibility?.reason,
        },
        { label: 'Advising reason', value: displayStatus(student.advisingReason) },
    ];
    const path = `/${role}/students/${encodeURIComponent(id)}`;
    const actions = role === 'admin'
        ? [{ label: 'View Schedule', to: `${path}/schedule`, primary: true }]
        : [
            { label: 'View Academic Records', to: `${path}/academic-records` },
            { label: 'Open Schedule & Preferences', to: `${path}/scheduling-review` },
        ];

    if (role === 'advisor') {
        actions.push(
            { label: 'Request Extra Hours', to: `${path}/extra-hours/new` },
            { label: 'Manage Graduation Plan', to: `${path}/graduation-plan`, state: { from: path } },
        );
    } else if (role === 'coordinator') {
        actions.push({ label: 'View mandatory courses', to: `${path}/mandatory-courses` });
    }

    if (role === 'coordinator' || role === 'admin') {
        actions.push({
            label: 'View Schedule History',
            to: `${path}/schedule-activity-history`,
            state: { studentName: student.fullName, studentNumber: student.studentNumber },
        });
    }

    return (
        <StudentDetails
            student={{ ...student, studentType: 'ADVISING' }}
            actions={actions.map((action) => ({ ...action, primary: true }))}
            advisingFields={advisingFields}
        />
    );
}

export function AdvisingStudentSummary({
    student,
    role = 'advisor',
    onBack,
    loading = false,
    error = false,
    onRetry,
}) {
    return (
        <section className="space-y-6" aria-label="Advising-student details">
            {onBack && (
                <StudentBreadcrumbs onDirectoryClick={onBack} studentName={student?.fullName} />
            )}

            {loading ? (
                <StudentDetailsSkeleton />
            ) : error ? (
                <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-6 space-y-3">
                    <p className="text-sm font-medium text-destructive">Unable to load student advising details.</p>
                    {onRetry && <Button type="button" size="sm" onClick={onRetry}>Try again</Button>}
                </div>
            ) : !student ? (
                <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
                    Student details are not available.
                </div>
            ) : (
                <AdvisingStudentDetails key={student.id} student={student} role={role} />
            )}
        </section>
    );
}

import { SkeletonText } from '@/components/shared/ApprovedSkeletons.jsx';
import { useEffect, useId, useRef, useState } from 'react';
import {
    AlertCircle,
    CalendarDays,
    CheckSquare,
    ChevronDown,
    Clock3,
    GraduationCap,
    Info,
    Layers3,
    PlusCircle,
    RotateCcw,
} from 'lucide-react';

import { getAdvisingCreditHours } from '../../api/studentFeatures.js';

function CreditRow({
    icon: Icon,
    label,
    value,
    emphasized = false,
    info,
}) {
    return (
        <div
            className={[
                'scheduling-credit-row',
                emphasized ? 'is-emphasized' : '',
            ].filter(Boolean).join(' ')}
        >
            <div className="scheduling-credit-row__label">
                <Icon size={17} strokeWidth={1.8} />

                <span>{label}</span>

                {info && (
                    <span title={info}>
                        <Info size={13} />
                    </span>
                )}
            </div>

            <strong>{value} h</strong>
        </div>
    );
}

export default function SchedulingHeaderCreditHours({
    studentId,
    termId,
    scheduleStatus,
    refreshKey,
    creditHourAllowance,
}) {
    const [open, setOpen] = useState(false);
    const [retry, setRetry] = useState(0);

    const [result, setResult] = useState({
        status: 'loading',
        data: null,
        error: '',
    });

    const rootRef = useRef(null);
    const popoverId = useId();

    useEffect(() => {
        if (!studentId || !termId || scheduleStatus === 'loading') {
            return undefined;
        }

        const controller = new AbortController();

        setResult({
            status: 'loading',
            data: null,
            error: '',
        });

        getAdvisingCreditHours(studentId, termId, {
            signal: controller.signal,
        })
            .then((data) => {
                if (!controller.signal.aborted) {
                    setResult({
                        status: 'success',
                        data,
                        error: '',
                    });
                }
            })
            .catch((error) => {
                if (!controller.signal.aborted) {
                    setResult({
                        status: 'error',
                        data: null,
                        error:
                            error.response?.data?.error?.message ||
                            'Unable to load credit-hour details.',
                    });
                }
            });

        return () => controller.abort();
    }, [
        studentId,
        termId,
        scheduleStatus,
        refreshKey,
        retry,
    ]);

    useEffect(() => {
        if (!open) return undefined;

        function closeOutside(event) {
            if (!rootRef.current?.contains(event.target)) {
                setOpen(false);
            }
        }

        function closeEscape(event) {
            if (event.key === 'Escape') {
                setOpen(false);
            }
        }

        document.addEventListener('pointerdown', closeOutside);
        document.addEventListener('keydown', closeEscape);

        return () => {
            document.removeEventListener('pointerdown', closeOutside);
            document.removeEventListener('keydown', closeEscape);
        };
    }, [open]);

    useEffect(() => {
        setOpen(false);
    }, [studentId, termId]);

    const data = result.data;

    // The student's calculated allowance is available independently
    // of a schedule draft. Schedule-specific values still come from
    // getAdvisingCreditHours when that endpoint succeeds.
    const rawAllowance = creditHourAllowance?.allowedHours;
    const fallbackAllowed =
        rawAllowance !== null &&
        rawAllowance !== undefined &&
        rawAllowance !== '' &&
        Number.isFinite(Number(rawAllowance))
            ? Number(rawAllowance)
            : null;

    const hasBreakdown = result.status === 'success' && data != null;
    const showAllowanceOnly = !hasBreakdown && fallbackAllowed !== null;

    const selected = Number(data?.selectedHours ?? 0);
    const allowed = Number(data?.allowedHours ?? 0);
    const extra = Number(data?.extraHours ?? 0);
    const remaining = Number(data?.remainingHours ?? 0);

    const percentage =
        allowed > 0
            ? Math.max(
                0,
                Math.min(100, (selected / allowed) * 100)
            )
            : 0;

    const label =
        hasBreakdown
            ? `${selected} / ${allowed} hours`
            : showAllowanceOnly
                ? `${fallbackAllowed} h allowed`
                : result.status === 'loading'
                    ? 'Loading hours…'
                    : 'Hours unavailable';

    return (
        <div
    className="scheduling-credit"
    ref={rootRef}
    data-credit-tone={
        remaining < 0
            ? 'over'
            : percentage <= 25
                ? 'pale'
                : percentage <= 50
                    ? 'soft'
                    : percentage <= 75
                        ? 'mint'
                        : percentage < 100
                            ? 'deep'
                            : 'full'
    }
>

            {/* CREDIT HOURS BUTTON */}
            <button
                type="button"
                className={[
                    'scheduling-credit__trigger',
                    open ? 'is-open' : '',
                ].filter(Boolean).join(' ')}
                onClick={() => setOpen((previous) => !previous)}
                aria-expanded={open}
                aria-controls={popoverId}
                aria-haspopup="dialog"
            >
                <div className="scheduling-credit__trigger-line">

    <Clock3 size={16} aria-hidden="true" />

    <span className="scheduling-header-control-label">
        Credit hours
    </span>

    <ChevronDown
        size={18}
        className={open ? 'is-rotated' : ''}
    />

</div>

<strong className="scheduling-credit__trigger-value">
    {label}
</strong>

                <div className="scheduling-credit__bar">
                    <span
                        style={{
                            width: `${percentage}%`,
                        }}
                    />
                </div>
            </button>

            {/* CREDIT HOURS DROPDOWN */}
            {open && (
                <div
                    id={popoverId}
                    className="scheduling-credit__popover"
                    role="dialog"
                    aria-label="Credit Hours Details"
                >
                    <div className="scheduling-credit__heading">
                        <div className="scheduling-credit__heading-icon">
                            <GraduationCap size={22} />
                        </div>

                        <h3>Credit Hours Details</h3>

                    </div>

                    {result.status === 'loading' && !showAllowanceOnly && (
                        <div role="status" aria-busy="true" aria-label="Loading credit-hour details" className="space-y-2"><span className="sr-only">Loading credit-hour details</span><SkeletonText lines={4} /></div>
                    )}

                    {result.status === 'error' && !showAllowanceOnly && (
                        <>
                            <p
                                role="alert"
                                className="scheduling-credit__message"
                            >
                                <AlertCircle size={17} />
                                {result.error}
                            </p>
                            <button
                                type="button"
                                onClick={() => setRetry((value) => value + 1)}
                                className="coordinator-text-link"
                            >
                                Try again
                            </button>
                        </>
                    )}

                    {showAllowanceOnly && (
                        <div className="scheduling-credit__rows">
                            <CreditRow
                                icon={Layers3}
                                label="Credit-hour allowance"
                                value={fallbackAllowed}
                                emphasized
                            />
                            <p className="scheduling-credit__message">
                                Create or load an advising schedule draft to view
                                selected, extra and remaining credit hours.
                            </p>
                        </div>
                    )}

                    {hasBreakdown && (
                        <>
                            {/* CIRCULAR PROGRESS */}
                            <div className="scheduling-credit__summary">
                                <div
                                    className="scheduling-credit__ring"
                                    style={{
                                        '--credit-progress': `${percentage}%`,
                                    }}
                                >
                                    <div className="scheduling-credit__ring-center">
                                        {Math.round(percentage)}%
                                    </div>
                                </div>

                                <div className="scheduling-credit__summary-text">
                                    <strong>
                                        {selected} / {allowed} hours
                                    </strong>

                                   
                                </div>

                                <span
                                    className={[
                                        'scheduling-credit__remaining',
                                        remaining < 0 ? 'is-over' : '',
                                    ].filter(Boolean).join(' ')}
                                >
                                    {remaining >= 0
                                        ? `${remaining} h remaining`
                                        : `${Math.abs(remaining)} h over`}
                                </span>
                            </div>

                            {/* CREDIT HOURS BREAKDOWN */}
                            <div className="scheduling-credit__rows">

                                <CreditRow
                                    icon={PlusCircle}
                                    label="Extra selected hours"
                                    value={extra}
                                    />

                                <CreditRow
    icon={CalendarDays}
    label="Allowed hours"
    value={allowed}
    emphasized
/>

                                <CreditRow
                                    icon={CheckSquare}
                                    label="Selected hours"
                                    value={selected}
                                />

                                <CreditRow
                                    icon={RotateCcw}
                                    label="Remaining hours"
                                    value={remaining}
                                />
                            </div>

                        
                        </>
                    )}
                </div>
            )}
        </div>
    );
}
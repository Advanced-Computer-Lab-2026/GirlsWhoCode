import { useEffect, useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    ArrowLeft,
    GraduationCap,
    Calendar,
    Save,
    Trash2,
    CheckCircle2,
    AlertTriangle,
    Info,
    RefreshCw,
    Plus,
    X,
    Lock,
    EyeOff,
    Check,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import PageLoadingFallback from '@/components/shared/PageLoadingFallback.jsx';
import {
    getGraduationPlan,
    saveGraduationPlan,
    deleteGraduationPlan,
} from '../api/graduationPlan.js';

export function GraduationPlanPage() {
    const { studentId } = useParams();
    const navigate = useNavigate();

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState(null);
    const [context, setContext] = useState(null);
    const [retry, setRetry] = useState(0);

    // Local draft course assignments: array of { courseId, targetAcademicTermId, fulfillmentType, exitExamRequestId }
    const [assignments, setAssignments] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [feedback, setFeedback] = useState(null);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [showFinalizeConfirm, setShowFinalizeConfirm] = useState(false);

    useEffect(() => {
        if (!studentId) return;
        const controller = new AbortController();
        setLoading(true);
        setError(null);
        setFeedback(null);

        getGraduationPlan(studentId, { signal: controller.signal })
            .then((data) => {
                setContext(data);
                if (data.plan?.courseAssignments) {
                    setAssignments(
                        data.plan.courseAssignments.map((a) => ({
                            courseId: String(a.courseId?._id || a.courseId),
                            targetAcademicTermId: a.targetAcademicTermId
                                ? String(a.targetAcademicTermId?._id || a.targetAcademicTermId)
                                : null,
                            fulfillmentType: a.fulfillmentType || 'COURSE',
                            exitExamRequestId: a.exitExamRequestId ? String(a.exitExamRequestId) : null,
                        }))
                    );
                } else {
                    setAssignments([]);
                }
                setLoading(false);
            })
            .catch((err) => {
                if (controller.signal.aborted) return;
                setError(err.response?.data?.error?.message || 'Failed to load graduation plan details.');
                setLoading(false);
            });

        return () => controller.abort();
    }, [studentId, retry]);

    // Fast lookup maps
    const student = context?.student;
    const allowance = context?.allowance || 34;
    const remainingCourses = context?.remainingCourses || [];
    const upcomingTerms = context?.upcomingTerms || [];
    const approvedExitExams = context?.approvedExitExams || [];
    const existingPlan = context?.plan;

    const remainingById = useMemo(
        () => new Map(remainingCourses.map((c) => [c._id, c])),
        [remainingCourses]
    );

    const termsById = useMemo(
        () => new Map(upcomingTerms.map((t) => [t._id, t])),
        [upcomingTerms]
    );

    const approvedExitExamCourseMap = useMemo(
        () => new Map(approvedExitExams.map((e) => [String(e.courseId), e])),
        [approvedExitExams]
    );

    // Set of assigned course IDs
    const assignedCourseIdSet = useMemo(
        () => new Set(assignments.map((a) => a.courseId)),
        [assignments]
    );

    const [excludedTermIds, setExcludedTermIds] = useState(new Set());
    const [termCount, setTermCount] = useState(4);

    // Terms to display (first 4 upcoming terms, minus any removed by advisor)
    const displayedTerms = useMemo(() => {
        if (!upcomingTerms.length) return [];
        const base = upcomingTerms.slice(0, termCount);
        const assignedTermIds = new Set(
            assignments
                .filter((a) => a.fulfillmentType === 'COURSE' && a.targetAcademicTermId)
                .map((a) => a.targetAcademicTermId)
        );
        const baseIds = new Set(base.map((t) => t._id));
        const extra = upcomingTerms.filter((t) => assignedTermIds.has(t._id) && !baseIds.has(t._id));
        const combined = [...base, ...extra].filter((t) => !excludedTermIds.has(t._id));
        return combined.sort((a, b) => a.chronoKey - b.chronoKey);
    }, [upcomingTerms, termCount, assignments, excludedTermIds]);

    const displayedTermIdSet = useMemo(() => new Set(displayedTerms.map((t) => t._id)), [displayedTerms]);
    const nextAvailableTerm = useMemo(() => {
        return upcomingTerms.find((t) => !displayedTermIdSet.has(t._id));
    }, [upcomingTerms, displayedTermIdSet]);

    const handleAddNextTerm = () => {
        if (!nextAvailableTerm) return;
        if (excludedTermIds.has(nextAvailableTerm._id)) {
            setExcludedTermIds((prev) => {
                const next = new Set(prev);
                next.delete(nextAvailableTerm._id);
                return next;
            });
        } else {
            setTermCount((c) => c + 1);
        }
    };

    const handleRemoveTerm = (termToRemove) => {
        const termId = termToRemove._id;
        const affectedCourses = assignments.filter(
            (a) => a.fulfillmentType === 'COURSE' && a.targetAcademicTermId === termId
        );
        if (affectedCourses.length > 0) {
            setAssignments((prev) =>
                prev.filter((a) => !(a.fulfillmentType === 'COURSE' && a.targetAcademicTermId === termId))
            );
        }
        setExcludedTermIds((prev) => new Set([...prev, termId]));
        setFeedback({
            type: 'info',
            message: `Removed ${termToRemove.academicYear} · ${termToRemove.season}${
                affectedCourses.length > 0
                    ? ` and returned ${affectedCourses.length} course(s) to unassigned.`
                    : '.'
            }`,
        });
    };

    // Assignments grouped by term
    const assignmentsByTerm = useMemo(() => {
        const map = new Map();
        for (const term of displayedTerms) {
            map.set(term._id, []);
        }
        for (const a of assignments) {
            if (a.fulfillmentType === 'COURSE' && a.targetAcademicTermId) {
                if (!map.has(a.targetAcademicTermId)) map.set(a.targetAcademicTermId, []);
                map.get(a.targetAcademicTermId).push(a);
            }
        }
        return map;
    }, [displayedTerms, assignments]);

    // Exit exam fulfillments
    const exitExamAssignments = useMemo(() => {
        return assignments.filter((a) => a.fulfillmentType === 'APPROVED_EXIT_EXAM');
    }, [assignments]);

    // Unassigned remaining courses
    const unassignedCourses = useMemo(() => {
        return remainingCourses.filter((c) => {
            if (assignedCourseIdSet.has(c._id)) return false;
            if (!searchTerm.trim()) return true;
            const q = searchTerm.toLowerCase();
            return c.courseCode.toLowerCase().includes(q) || c.name.toLowerCase().includes(q);
        });
    }, [remainingCourses, assignedCourseIdSet, searchTerm]);

    // Calculate term credit hours & validation
    const termStats = useMemo(() => {
        const stats = new Map();
        for (const term of displayedTerms) {
            const list = assignmentsByTerm.get(term._id) || [];
            const totalCredits = list.reduce((sum, a) => {
                const c = remainingById.get(a.courseId);
                return sum + (c?.creditHours || 0);
            }, 0);
            const isSummer = term.season === 'SUMMER';
            const limit = isSummer ? 10 : (term.allowance || allowance);
            stats.set(term._id, {
                totalCredits,
                limit,
                isSummer,
                exceedsLimit: totalCredits > limit,
            });
        }
        return stats;
    }, [displayedTerms, assignmentsByTerm, remainingById, allowance]);

    // Real-time client-side checks for warning banners
    const clientValidation = useMemo(() => {
        const warnings = [];
        const courseTermMap = new Map();

        for (const a of assignments) {
            if (a.fulfillmentType === 'COURSE' && a.targetAcademicTermId) {
                const term = termsById.get(a.targetAcademicTermId);
                const course = remainingById.get(a.courseId);
                if (term && course) {
                    courseTermMap.set(course._id, term.chronoKey);
                    courseTermMap.set(course.courseCode, term.chronoKey);

                    // Season check
                    if (course.offeringSeasons?.length && !course.offeringSeasons.includes(term.season)) {
                        warnings.push(`${course.courseCode} is offered in [${course.offeringSeasons.join(', ')}], but placed in ${term.season}.`);
                    }
                }
            }
        }

        // Prerequisite check
        for (const a of assignments) {
            if (a.fulfillmentType !== 'COURSE') continue;
            const course = remainingById.get(a.courseId);
            if (!course) continue;
            const courseChrono = courseTermMap.get(course._id);

            for (const p of course.prerequisites || []) {
                const pChrono = courseTermMap.get(p._id) ?? courseTermMap.get(p.courseCode);
                if (pChrono !== undefined && pChrono >= courseChrono) {
                    warnings.push(`${course.courseCode} placed in same term or before prerequisite ${p.courseCode}.`);
                }
            }
        }

        return warnings;
    }, [assignments, termsById, remainingById]);

    // Course assignment handlers
    const handleAssignCourse = (courseId, termId) => {
        const course = remainingById.get(courseId);
        const term = termsById.get(termId);
        const stats = termStats.get(termId);

        if (course && stats) {
            const limit = stats.limit || (term?.season === 'SUMMER' ? 10 : (term?.allowance || allowance));
            if (stats.totalCredits + (course.creditHours || 0) > limit) {
                setFeedback({
                    type: 'error',
                    message: `Cannot add ${course.courseCode} (${course.creditHours} Cr.) to ${term?.academicYear || ''} ${term?.season || 'this term'}: total would become ${stats.totalCredits + course.creditHours} Cr., exceeding the term limit of ${limit} credit hours.`,
                });
                return;
            }
        }

        setAssignments((prev) => [
            ...prev.filter((a) => a.courseId !== courseId),
            {
                courseId,
                targetAcademicTermId: termId,
                fulfillmentType: 'COURSE',
                exitExamRequestId: null,
            },
        ]);
        setFeedback(null);
    };

    const handleAssignExitExam = (courseId) => {
        const exitExam = approvedExitExamCourseMap.get(courseId);
        setAssignments((prev) => [
            ...prev.filter((a) => a.courseId !== courseId),
            {
                courseId,
                targetAcademicTermId: null,
                fulfillmentType: 'APPROVED_EXIT_EXAM',
                exitExamRequestId: exitExam?._id || null,
            },
        ]);
        setFeedback(null);
    };

    const handleRemoveAssignment = (courseId) => {
        setAssignments((prev) => prev.filter((a) => a.courseId !== courseId));
        setFeedback(null);
    };

    // Save action: draft vs finalized
    const handleSave = async (isDraft) => {
        try {
            setSaving(true);
            setFeedback(null);
            const response = await saveGraduationPlan(studentId, {
                courseAssignments: assignments,
                isDraft,
            });

            setFeedback({
                type: 'success',
                message: response.message || (isDraft ? 'Private draft saved successfully.' : 'Graduation plan finalized successfully!'),
                warnings: response.validation?.warnings || [],
            });

            // Update plan context
            setContext((prev) => ({
                ...prev,
                plan: response.data,
            }));
        } catch (err) {
            const data = err.response?.data;
            const errData = data?.error;
            const errList =
                errData?.errors ||
                data?.validation?.errors ||
                (Array.isArray(data?.errors) ? data.errors : []) ||
                [];
            const message =
                (typeof errData === 'string' ? errData : errData?.message) ||
                data?.message ||
                err.message ||
                'Graduation plan cannot be finalized yet.';
            setFeedback({
                type: 'error',
                message,
                errors: errList,
            });
        } finally {
            setSaving(false);
        }
    };

    // Delete action
    const handleDelete = async () => {
        try {
            setDeleting(true);
            setFeedback(null);
            await deleteGraduationPlan(studentId);
            setAssignments([]);
            setContext((prev) => ({
                ...prev,
                plan: null,
            }));
            setShowDeleteConfirm(false);
            setFeedback({
                type: 'success',
                message: 'Draft graduation plan was deleted successfully.',
            });
        } catch (err) {
            setFeedback({
                type: 'error',
                message: err.response?.data?.error?.message || 'Failed to delete graduation plan.',
            });
        } finally {
            setDeleting(false);
        }
    };

    const isSubmitted = existingPlan?.status && existingPlan.status !== 'DRAFT';

    if (loading) {
        return (
            <div className="p-8">
                <PageLoadingFallback />
            </div>
        );
    }

    if (error) {
        return (
            <main className="mx-auto max-w-7xl p-6 space-y-4">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(`/advisor/students/${encodeURIComponent(studentId)}`)}
                    className="gap-1.5"
                >
                    <ArrowLeft className="size-4" />
                    Back to student profile
                </Button>
                <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-6 space-y-3">
                    <h2 className="text-lg font-semibold text-destructive">Unable to load graduation plan</h2>
                    <p className="text-sm text-muted-foreground">{error}</p>
                    <Button type="button" onClick={() => setRetry((r) => r + 1)}>
                        <RefreshCw className="mr-2 size-4" /> Try Again
                    </Button>
                </div>
            </main>
        );
    }

    return (
        <main className="mx-auto max-w-7xl space-y-6 text-foreground p-4 sm:p-6">
            {/* ── Reversible Navigation ── */}
            <div>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(`/advisor/students/${encodeURIComponent(studentId)}`)}
                    className="h-8 gap-1.5 text-xs font-medium"
                >
                    <ArrowLeft className="size-3.5" />
                    Back to student profile
                </Button>
            </div>

            {/* ── Header ── */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Graduation Plan</h1>
                        {existingPlan?.status === 'DRAFT' ? (
                            <Badge variant="outline" className="gap-1 border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400 font-semibold">
                                <EyeOff className="size-3" />
                                Private Draft (Visible only to you)
                            </Badge>
                        ) : isSubmitted ? (
                            <Badge variant="outline" className="gap-1 border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-400 font-semibold">
                                <Lock className="size-3" />
                                Submitted ({existingPlan?.coordinatorDecision || 'Pending Review'})
                            </Badge>
                        ) : (
                            <Badge variant="outline" className="border-border bg-muted/60 text-muted-foreground font-medium">
                                No Plan Created Yet
                            </Badge>
                        )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                        Assign every remaining course to upcoming terms (Winter, Spring, Summer) or approved exit exams.
                    </p>
                </div>

                {/* ── Action Buttons ── */}
                {!isSubmitted && (
                    <div className="flex flex-wrap items-center gap-2">
                        {existingPlan && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setShowDeleteConfirm(true)}
                                disabled={saving || deleting}
                                className="text-destructive border-destructive/30 hover:bg-destructive/10 text-xs font-semibold"
                            >
                                <Trash2 className="mr-1.5 size-3.5" />
                                Delete Draft
                            </Button>
                        )}
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleSave(true)}
                            disabled={saving || deleting}
                            className="text-xs font-semibold gap-1.5"
                        >
                            <Save className="size-3.5 text-primary" />
                            {saving ? 'Saving Draft…' : 'Save Private Draft'}
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => setShowFinalizeConfirm(true)}
                            disabled={saving || deleting}
                            className="text-xs font-semibold gap-1.5"
                        >
                            <CheckCircle2 className="size-3.5" />
                            {saving ? 'Validating…' : 'Finalize Plan'}
                        </Button>
                    </div>
                )}
            </div>

            {/* ── Finalize Plan Warning / Confirmation Dialog ── */}
            {showFinalizeConfirm && (
                <div role="alertdialog" className="rounded-xl border border-primary/30 bg-primary/5 p-5 space-y-3">
                    <div className="flex items-start gap-3">
                        <AlertTriangle className="size-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                            <h3 className="text-sm font-bold text-foreground">Finalize & Submit Graduation Plan?</h3>
                            <p className="text-xs text-muted-foreground leading-relaxed">
                                Once finalized, this graduation plan will be submitted for coordinator review and can no longer be edited or deleted. Please ensure all course offerings, prerequisites, and credit-hour limits are satisfied.
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                                setShowFinalizeConfirm(false);
                                handleSave(false);
                            }}
                            disabled={saving}
                            className="text-xs font-semibold gap-1.5"
                        >
                            <CheckCircle2 className="size-3.5" />
                            {saving ? 'Submitting…' : 'Yes, Finalize & Submit'}
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setShowFinalizeConfirm(false)}
                            disabled={saving}
                            className="text-xs font-medium"
                        >
                            Cancel
                        </Button>
                    </div>
                </div>
            )}

            {/* ── Delete Confirmation Dialog ── */}
            {showDeleteConfirm && (
                <div role="alertdialog" className="rounded-xl border border-destructive/40 bg-destructive/10 p-5 space-y-3">
                    <div className="flex items-start gap-3">
                        <AlertTriangle className="size-5 text-destructive shrink-0 mt-0.5" />
                        <div className="space-y-1">
                            <h3 className="text-sm font-bold text-destructive">Delete Draft Graduation Plan</h3>
                            <p className="text-xs text-muted-foreground">
                                Are you sure you want to delete this draft graduation plan? All current assignments will be cleared. This action cannot be undone.
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                        <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={handleDelete}
                            disabled={deleting}
                            className="text-xs font-semibold"
                        >
                            {deleting ? 'Deleting…' : 'Yes, Delete Draft'}
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setShowDeleteConfirm(false)}
                            disabled={deleting}
                            className="text-xs font-medium"
                        >
                            Cancel
                        </Button>
                    </div>
                </div>
            )}

            {/* ── Feedback Message (Success / Error / Warnings) ── */}
            {feedback && (
                <div
                    role={feedback.type === 'error' ? 'alert' : 'status'}
                    className={`rounded-xl border p-4 text-sm flex items-start justify-between gap-3 ${
                        feedback.type === 'error'
                            ? 'border-destructive/40 bg-destructive/10 text-destructive'
                            : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                    }`}
                >
                    <div className="space-y-1.5 flex-1">
                        <div className="flex items-center gap-2 font-semibold text-xs sm:text-sm">
                            {feedback.type === 'error' ? (
                                <AlertTriangle className="size-4 shrink-0 text-destructive" />
                            ) : (
                                <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            )}
                            <span>{feedback.message}</span>
                        </div>
                        {feedback.errors?.length > 0 && (
                            <ul className="list-disc pl-5 text-xs space-y-1">
                                {feedback.errors.map((e, idx) => (
                                    <li key={idx} className="leading-relaxed">{e}</li>
                                ))}
                            </ul>
                        )}
                        {feedback.warnings?.length > 0 && (
                            <ul className="list-disc pl-5 text-xs space-y-1 text-muted-foreground">
                                {feedback.warnings.map((w, idx) => (
                                    <li key={idx} className="leading-relaxed">{w}</li>
                                ))}
                            </ul>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={() => setFeedback(null)}
                        className="text-muted-foreground hover:text-foreground p-1 rounded-sm -mr-1 -mt-1"
                        aria-label="Dismiss message"
                    >
                        <X className="size-4" />
                    </button>
                </div>
            )}

            {/* ── Student Summary Card ── */}
            {student && (
                <Card className="p-5">
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
                        <div>
                            <span className="text-muted-foreground block">Student</span>
                            <span className="font-semibold text-sm text-foreground">{student.fullName}</span>
                            <span className="font-mono text-muted-foreground block">{student.studentNumber}</span>
                        </div>
                        <div>
                            <span className="text-muted-foreground block">Major / Faculty</span>
                            <span className="font-semibold text-foreground">{student.major} ({student.faculty})</span>
                        </div>
                        <div>
                            <span className="text-muted-foreground block">Current Semester</span>
                            <span className="font-semibold text-foreground">Semester {student.currentSemester}</span>
                        </div>
                        <div>
                            <span className="text-muted-foreground block">Cumulative GPA</span>
                            <span className="font-semibold text-primary">{student.gpa?.toFixed(2) || 'N/A'}</span>
                        </div>
                        <div>
                            <span className="text-muted-foreground block">Academic Standing</span>
                            <span className="font-semibold capitalize text-foreground">{student.academicStanding?.replace(/_/g, ' ') || 'Good Standing'}</span>
                        </div>
                        <div className="rounded-lg bg-primary/10 border border-primary/20 p-2.5">
                            <span className="text-[10px] uppercase font-bold text-primary block leading-none">Max Allowance</span>
                            <span className="text-base font-extrabold text-primary">{allowance} Cr. Hrs</span>
                            <span className="text-[10px] text-muted-foreground block leading-tight">Per target term</span>
                        </div>
                    </div>
                </Card>
            )}

            {/* ── Client Validation Warning Bar ── */}
            {clientValidation.length > 0 && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                    <div className="flex items-center gap-1.5 font-bold">
                        <AlertTriangle className="size-4 shrink-0" />
                        <span>Advising Guidance & Sequencing Alerts:</span>
                    </div>
                    <ul className="list-disc pl-5 space-y-0.5">
                        {clientValidation.map((w, idx) => (
                            <li key={idx}>{w}</li>
                        ))}
                    </ul>
                </div>
            )}

            {/* ── Terms Grid (Upcoming Winter, Spring, Summer) ── */}
            <section className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <Calendar className="size-4 text-primary" />
                        <h2 className="text-base font-semibold">Assigned Graduation Terms</h2>
                    </div>
                    <div className="flex items-center gap-3">
                        {nextAvailableTerm && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleAddNextTerm}
                                className="h-7 text-xs font-semibold gap-1 border-primary/30 text-primary hover:bg-primary/10"
                            >
                                <Plus className="size-3" />
                                Add Next Term ({nextAvailableTerm.season} '{nextAvailableTerm.academicYear?.slice(2, 4)})
                            </Button>
                        )}
                        <span className="text-xs text-muted-foreground">
                            {assignments.length} of {remainingCourses.length} remaining courses planned
                        </span>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {displayedTerms.map((term) => {
                        const termAssignments = assignmentsByTerm.get(term._id) || [];
                        const stats = termStats.get(term._id) || { totalCredits: 0, limit: 28, exceedsLimit: false, isSummer: false };

                        return (
                            <Card key={term._id} className="flex flex-col justify-between p-4 space-y-3 border-border/80 bg-card">
                                <div>
                                    <div className="flex items-start justify-between border-b border-border/60 pb-2.5 gap-2">
                                        <div>
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <h3 className="font-bold text-sm text-foreground">
                                                    {term.academicYear} · {term.season}
                                                </h3>
                                                {term.season === 'SUMMER' ? (
                                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                                                        Summer (10 Cr. Max)
                                                    </span>
                                                ) : term.semesterNumber ? (
                                                    <span className="text-[10px] text-muted-foreground font-mono">
                                                        (Sem {term.semesterNumber})
                                                    </span>
                                                ) : null}
                                                {term.semesterNumber === 10 && (
                                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                                                        Final Semester
                                                    </span>
                                                )}
                                            </div>
                                            <span className="text-[11px] text-muted-foreground block mt-0.5">Upcoming Target Term</span>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <Badge
                                                variant="outline"
                                                className={`font-mono text-xs ${
                                                    stats.exceedsLimit
                                                        ? 'border-destructive/50 bg-destructive/15 text-destructive font-bold'
                                                        : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-semibold'
                                                }`}
                                            >
                                                {stats.totalCredits} / {stats.limit} Cr.
                                            </Badge>
                                            {!isSubmitted && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveTerm(term)}
                                                    className="text-muted-foreground hover:text-destructive p-1 rounded-sm transition-colors"
                                                    title={`Remove ${term.academicYear} ${term.season} and return its courses to unassigned`}
                                                    aria-label={`Remove term ${term.academicYear} ${term.season}`}
                                                >
                                                    <Trash2 className="size-3.5" />
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Assigned Courses in this term */}
                                    <div className="space-y-2 mt-3 min-h-[120px]">
                                        {termAssignments.length === 0 ? (
                                            <div className="rounded-lg border border-dashed border-border/60 p-4 text-center text-xs text-muted-foreground">
                                                No courses assigned to this term yet.
                                            </div>
                                        ) : (
                                            termAssignments.map((a) => {
                                                const c = remainingById.get(a.courseId);
                                                if (!c) return null;
                                                const seasonMismatch = c.offeringSeasons?.length && !c.offeringSeasons.includes(term.season);

                                                return (
                                                    <div
                                                        key={a.courseId}
                                                        className={`rounded-lg border p-2.5 text-xs space-y-1.5 transition-all ${
                                                            seasonMismatch
                                                                ? 'border-amber-500/40 bg-amber-500/5'
                                                                : 'border-border bg-muted/20'
                                                        }`}
                                                    >
                                                        <div className="flex items-start justify-between gap-1.5">
                                                            <div>
                                                                <span className="font-mono font-bold text-primary">{c.courseCode}</span>
                                                                <p className="font-medium text-foreground line-clamp-1">{c.name}</p>
                                                            </div>
                                                            {!isSubmitted && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleRemoveAssignment(a.courseId)}
                                                                    className="text-muted-foreground hover:text-destructive p-0.5 rounded-sm"
                                                                    title="Remove course from term"
                                                                >
                                                                    <X className="size-3.5" />
                                                                </button>
                                                            )}
                                                        </div>

                                                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                                            <Badge variant="secondary" className="px-1.5 py-0">
                                                                {c.creditHours} Cr. Hrs
                                                            </Badge>
                                                            {c.prerequisites?.length > 0 && (
                                                                <span className="text-muted-foreground font-mono">
                                                                    Req: {c.prerequisites.map((p) => p.courseCode).join(', ')}
                                                                </span>
                                                            )}
                                                            {seasonMismatch && (
                                                                <Badge variant="outline" className="text-amber-700 dark:text-amber-400 border-amber-500/40">
                                                                    Season: {c.offeringSeasons.join('/')}
                                                                </Badge>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            </Card>
                        );
                    })}

                    {/* Exit Exam Column */}
                    {approvedExitExams.length > 0 && (
                        <Card className="flex flex-col justify-between p-4 space-y-3 border-purple-500/30 bg-purple-500/5">
                            <div>
                                <div className="flex items-center justify-between border-b border-purple-500/20 pb-2.5">
                                    <div>
                                        <h3 className="font-bold text-sm text-foreground">Approved Exit Exams</h3>
                                        <span className="text-[11px] text-muted-foreground">Exempted Course Replacements</span>
                                    </div>
                                    <Badge variant="outline" className="border-purple-500/40 text-purple-700 dark:text-purple-400 text-xs font-semibold">
                                        Exit Exam Waiver
                                    </Badge>
                                </div>

                                <div className="space-y-2 mt-3 min-h-[120px]">
                                    {exitExamAssignments.length === 0 ? (
                                        <div className="rounded-lg border border-dashed border-purple-500/30 p-4 text-center text-xs text-muted-foreground">
                                            No approved exit exams assigned to replace failed courses.
                                        </div>
                                    ) : (
                                        exitExamAssignments.map((a) => {
                                            const c = remainingById.get(a.courseId);
                                            return (
                                                <div key={a.courseId} className="rounded-lg border border-purple-500/30 bg-purple-500/10 p-2.5 text-xs space-y-1">
                                                    <div className="flex items-start justify-between">
                                                        <div>
                                                            <span className="font-mono font-bold text-purple-700 dark:text-purple-400">{c?.courseCode || 'Course'}</span>
                                                            <p className="font-medium text-foreground">{c?.name}</p>
                                                        </div>
                                                        {!isSubmitted && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleRemoveAssignment(a.courseId)}
                                                                className="text-muted-foreground hover:text-destructive p-0.5"
                                                            >
                                                                <X className="size-3.5" />
                                                            </button>
                                                        )}
                                                    </div>
                                                    <span className="text-[10px] text-purple-600 dark:text-purple-400 block font-medium">
                                                        Fulfillment via Approved Exit Exam
                                                    </span>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>
                        </Card>
                    )}
                </div>
            </section>

            {/* ── Remaining Unassigned Courses Tray ── */}
            <section className="space-y-3 pt-2">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <GraduationCap className="size-4 text-primary" />
                        <h2 className="text-base font-semibold">
                            Remaining Degree Requirements ({unassignedCourses.length} Unassigned)
                        </h2>
                    </div>

                    <div className="w-full sm:w-64">
                        <input
                            type="search"
                            placeholder="Filter remaining courses…"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full rounded-md border border-border bg-background px-3 py-1.5 text-xs shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        />
                    </div>
                </div>

                {unassignedCourses.length === 0 ? (
                    <Card className="p-8 text-center border-dashed">
                        <Check className="size-8 text-emerald-500 mx-auto mb-2" />
                        <p className="text-sm font-semibold text-foreground">All remaining courses have been assigned!</p>
                        <p className="text-xs text-muted-foreground mt-1">
                            You can now finalize and submit the graduation plan for coordinator review, or save it as a private draft.
                        </p>
                    </Card>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {unassignedCourses.map((c) => {
                            const hasExitExam = approvedExitExamCourseMap.has(c._id);

                            return (
                                <Card key={c._id} className="p-3.5 space-y-2 border-border/70 flex flex-col justify-between">
                                    <div className="space-y-1">
                                        <div className="flex items-start justify-between gap-1">
                                            <span className="font-mono font-bold text-sm text-primary">{c.courseCode}</span>
                                            <Badge variant="outline" className="text-[10px] font-mono">
                                                {c.creditHours} Cr.
                                            </Badge>
                                        </div>
                                        <h3 className="font-medium text-xs text-foreground line-clamp-1">{c.name}</h3>

                                        <div className="flex flex-wrap items-center gap-1 text-[10px] text-muted-foreground pt-1">
                                            <span className="font-semibold text-foreground/80">Seasons:</span>
                                            <span>{c.offeringSeasons?.join(', ') || 'Any'}</span>
                                        </div>

                                        {c.prerequisites?.length > 0 && (
                                            <div className="text-[10px] text-muted-foreground font-mono">
                                                <span>Prereq: </span>
                                                <span className="text-foreground/90 font-medium">{c.prerequisites.map((p) => p.courseCode).join(', ')}</span>
                                            </div>
                                        )}
                                    </div>

                                    {!isSubmitted && (
                                        <div className="pt-2 border-t border-border/40 space-y-1.5">
                                            <span className="text-[10px] text-muted-foreground font-medium block">Assign to term:</span>
                                            <div className="flex flex-wrap gap-1">
                                                {displayedTerms.map((t) => {
                                                    const stats = termStats.get(t._id);
                                                    const limit = stats?.limit || (t.season === 'SUMMER' ? 10 : (t.allowance || allowance));
                                                    const wouldExceed =
                                                        (stats?.totalCredits || 0) + (c.creditHours || 0) > limit;

                                                    return (
                                                        <Button
                                                            key={t._id}
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() => handleAssignCourse(c._id, t._id)}
                                                            disabled={wouldExceed}
                                                            title={
                                                                wouldExceed
                                                                    ? `Cannot add: ${t.season} currently has ${stats?.totalCredits || 0}/${limit} Cr. Adding ${c.courseCode} (+${c.creditHours} Cr.) would exceed limit.`
                                                                    : `Assign ${c.courseCode} to ${t.season} ${t.academicYear}`
                                                            }
                                                            className={`h-6 text-[10px] px-2 py-0 border-border ${
                                                                wouldExceed
                                                                    ? 'opacity-40 cursor-not-allowed bg-muted/60 text-muted-foreground'
                                                                    : 'hover:bg-primary/10 hover:text-primary'
                                                            }`}
                                                        >
                                                            <Plus className="size-2.5 mr-0.5" />
                                                            {t.season.slice(0, 3)} {t.academicYear.slice(2, 4)}
                                                        </Button>
                                                    );
                                                })}

                                                {hasExitExam && (
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => handleAssignExitExam(c._id)}
                                                        className="h-6 text-[10px] px-2 py-0 border-purple-500/40 text-purple-700 dark:text-purple-400 hover:bg-purple-500/10"
                                                    >
                                                        Exit Exam
                                                    </Button>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </Card>
                            );
                        })}
                    </div>
                )}
            </section>
        </main>
    );
}
export default GraduationPlanPage;

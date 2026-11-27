import MatchedTableSkeleton from '@/components/shared/MatchedTableSkeleton.jsx';
import { BookOpen, Calendar, CheckCircle2, FileText, Layers, Clock, ChevronDown, Download, GraduationCap } from 'lucide-react';
import DirectoryTabs from '@/components/advising/DirectoryTabs.jsx';
import { Card, CardHeader } from '@/components/ui/card';
import TableWithoutCheckboxes from '@/components/advising/TableWithoutCheckboxes.jsx';
import { Button } from '@/components/ui/button';
import { DirectoryResultsSkeleton } from './DirectorySkeletons.jsx';
import { SkeletonLine } from '../student-scheduling/SchedulingContentSkeleton.jsx';

const courseColumns = ['Code', 'Course Title', 'Credits'];

function SkeletonTable({ columns, rows = 4 }) {
    return <div className="academic-records-loading-table" aria-hidden="true">
        <table className="guc-student-table">
            <thead><tr>{columns.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{Array.from({ length: rows }, (_, index) => <tr key={index}>
                {columns.map((label, column) => <td key={label}>
                    <SkeletonLine width={column === 1 ? 'min(18rem, 85%)' : column === 0 ? '65%' : '60%'} />
                </td>)}
            </tr>)}</tbody>
        </table>
    </div>;
}

export function MandatoryCoursesCardBody({ loading = false }) {
    return <div className="acl-mandatory-card-body" role="status" aria-busy={loading} aria-label={loading ? 'Loading mandatory courses' : undefined}>
        <div className="mc-empty-content" aria-hidden={loading || undefined}>
            {loading ? <>
                <SkeletonLine width="4rem" height={64} style={{ borderRadius: 16 }} />
                <SkeletonLine width="min(16rem, 85%)" height={24} />
                <SkeletonLine width="min(28rem, 95%)" height={16} />
            </> : <>
                <div className="mc-empty-icon" aria-hidden="true"><BookOpen /><span className="mc-empty-rays"><i /><i /><i /></span></div>
                <h2>No Mandatory Courses</h2>
                <p>No failed or unattended courses remain mandatory for this term.</p>
            </>}
        </div>
    </div>;
}

export function MandatoryCoursesPendingBody() {
    return <div className="acl-mandatory-card-body" role="status" aria-busy="true" aria-label="Loading mandatory courses">
        <div className="mc-empty-content" aria-hidden="true">
            <SkeletonLine width="min(18rem, 80%)" height={20} />
            <SkeletonLine width="min(28rem, 95%)" height={14} />
        </div>
    </div>;
}

export function MandatoryCoursesTableLoading({ count, showDraftNotice = false }) {
    return <section className="acl-mandatory-results">
        {showDraftNotice && <div className="coordinator-mandatory-draft-notice rounded-lg border border-border bg-muted/40 p-4" aria-hidden="true"><SkeletonLine width="min(65rem, 90%)" /></div>}
        <MatchedTableSkeleton embedded resultsClassName="coordinator-advising-results-frame acl-mandatory-loading-frame" tableClassName="acl-mandatory-table" loadingLabel="Loading mandatory courses" rows={Math.min(10, Math.max(1, count))} pageButtons={Math.min(7, Math.ceil(count / 10) + 2)} columns={[
            { key: 'mandatoryCode', label: 'Course Code' },
            { key: 'mandatoryName', label: 'Course Name', skeletonWidth: '22ch' },
            { key: 'mandatoryCredits', label: 'Credit Hours', skeletonWidth: '4ch' },
            { key: 'mandatoryStatus', label: 'Status', skeletonPill: true, skeletonWidth: '14ch' },
            { key: 'mandatoryAction', label: 'Action', skeletonWidth: '6ch' },
        ]} />
    </section>;
}

export function TranscriptDownloadLoading() {
    return <div className="flex flex-col sm:items-end gap-1" aria-hidden="true">
        <Button type="button" disabled tabIndex={-1} className="inline-flex items-center gap-2">
            <Download className="size-4" />
            <span>Download Official Transcript PDF</span>
        </Button>
    </div>;
}

const transcriptSkeletonColumns = [
    ['courseCode', 'Course Code', '5.5rem', 14],
    ['name', 'Course Title', 'min(19rem, 85%)', 14],
    ['creditHours', 'Credits', '3rem', 14],
    ['grade', 'Grade', '2.5rem', 20],
    ['status', 'Attempt Result', '5rem', 22],
].map(([key, label, width, height]) => ({
    key, label, render: () => <SkeletonLine width={width} height={height} style={{ marginInline: 'auto' }} />,
}));

export function TranscriptRecordsLoading({ includeControls = true }) {
    return <section className="transcript-content academic-records-skeleton space-y-3" role="status"
        aria-label="Loading transcript" aria-busy="true">
        <span className="sr-only">Loading transcript</span>
        {includeControls && <div className="academic-records-transcript-controls rounded-xl border border-border bg-card p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" aria-hidden="true">
            <div className="space-y-2 w-full sm:max-w-sm">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">Select Academic Year</span>
                <div className="flex w-full items-center justify-between gap-1.5 rounded-lg border border-input py-2 pr-2 pl-2.5 h-8" data-slot="select-trigger" data-size="default">
                    <SkeletonLine width="6rem" />
                    <ChevronDown className="size-4 text-muted-foreground" />
                </div>
            </div>
            <TranscriptDownloadLoading />
        </div>}
        <section className="rounded-xl border border-border bg-card p-4 space-y-3" aria-hidden="true">
            <div className="academic-records-semester-toggle">
                <SkeletonLine width="min(9rem, 45%)" height={18} />
                <span className="academic-records-semester-meta">
                    <SkeletonLine width="8rem" height={20} style={{ borderRadius: 9999 }} />
                    <ChevronDown size={18} className="academic-records-chevron--open" />
                </span>
            </div>
            <TableWithoutCheckboxes className="academic-records-table transcript-records-table"
                columns={transcriptSkeletonColumns}
                rows={Array.from({ length: 6 }, (_, id) => ({ id }))} />
        </section>
    </section>;
}

const studentCurrentCourseColumns = [
    { key: 'code', label: 'Course Code', skeletonWidth: '7ch' },
    { key: 'name', label: 'Course Name', skeletonWidth: '18ch' },
    { key: 'creditHours', label: 'Credit Hours', skeletonWidth: '2ch' },
];

/**
 * The student's own Current Courses tab (embedded StudentRegisteredCoursesPage).
 * Uses the loaded card, heading, table and detail-panel markup so nothing moves when
 * data arrives. Staff current-course views keep AcademicRecordsLoading unchanged.
 */
export function StudentCurrentCoursesLoading({ includeControls = true }) {
    const Root = includeControls ? 'section' : 'div';
    return <Root className={includeControls ? 'academic-records-current-section space-y-4' : undefined} role="status"
        aria-label="Loading current courses" aria-busy="true">
        <span className="sr-only">Loading current courses</span>
        {includeControls && <Card aria-hidden="true">
            <CardHeader className="academic-records-current-heading">
                <div className="academic-records-current-heading-main">
                    <div className="space-y-2 academic-records-term-control">
                        <label className="text-sm font-medium">Academic Term</label>
                        <div data-slot="select-trigger" data-size="default"
                            className="flex w-full items-center justify-between gap-1.5 rounded-lg border border-input bg-transparent py-2 pr-2 pl-2.5 text-sm data-[size=default]:h-8">
                            <SkeletonLine width="9rem" />
                            <ChevronDown className="size-4 text-muted-foreground" />
                        </div>
                    </div>
                </div>
                <div className="academic-records-current-summary">
                    <span className="academic-records-current-credit-label flex items-center gap-2">
                        <GraduationCap className="size-4 shrink-0" />
                        <SkeletonLine width="11rem" />
                    </span>
                    <strong className="academic-records-current-credit-total"><span className="acl-skeleton-line acl-matched-cell" style={{ width: '2ch' }} /></strong>
                </div>
            </CardHeader>
        </Card>}
        <div className="academic-records-current-master-detail" aria-hidden="true">
            <div className="academic-records-current-results">
                <MatchedTableSkeleton embedded showPagination={false} rows={6} columns={studentCurrentCourseColumns}
                    tableClassName="academic-records-table academic-records-current-table" loadingLabel="Loading current courses" />
            </div>
            <aside className="academic-records-current-detail-panel">
                <div className="academic-records-course-detail-empty">
                    <BookOpen size={22} />
                    <p className="font-medium">Course details</p>
                    <p className="text-sm text-muted-foreground">Select a course to view its assigned lecture, tutorial and lab sessions.</p>
                </div>
            </aside>
        </div>
    </Root>;
}

// This shared loader follows the actual layout of each Advising Academic Records tab.
// The current-courses loader can omit the term selector when it is already on screen.
export function AcademicRecordsLoading({ studentSection = null, includeControls = true, refined = false, mandatoryTable = false }) {
    if (studentSection === 'registration') {
        return <div className="academic-records-current-section space-y-4 academic-records-skeleton" role="status"
            aria-label="Loading current courses" aria-busy="true">
            <span className="sr-only">Loading current courses</span>
            {includeControls && <div className="rounded-xl border border-border bg-card" aria-hidden="true">
                <div className="academic-records-current-heading academic-records-skeleton-heading">
                    <div className="academic-records-current-heading-main academic-records-term-control space-y-2">
                        <div className="acl-records-term-skeleton"><span>Academic term</span><SkeletonLine width="75%" /></div>
                    </div>
                    {mandatoryTable ? <dl className="academic-records-student-metrics acl-records-credit-metric">
                        <div>
                            <Clock size={20} aria-hidden="true" />
                            <dt><SkeletonLine width="7rem" height={14} /></dt>
                            <dd><SkeletonLine width="2.8rem" height={20} /></dd>
                        </div>
                    </dl> : <div className="academic-records-current-summary">
                        <SkeletonLine width="7rem" height={14} />
                        <SkeletonLine width="2.8rem" height={24} />
                    </div>}
                </div>
            </div>}
            <div className="academic-records-current-master-detail">
                <div className="academic-records-current-results">
                    <SkeletonTable columns={['Course Code', 'Course Name', 'Credit Hours']} rows={3} />
                </div>
                <aside className="academic-records-current-detail-panel" aria-hidden="true">
                    <div className="academic-records-course-detail-empty">
                        <BookOpen size={22} />
                        <span className="font-medium">Course details</span>
                        <SkeletonLine width="min(15rem, 80%)" />
                        <SkeletonLine width="min(11rem, 60%)" />
                    </div>
                </aside>
            </div>
        </div>;
    }

    if (studentSection === 'mandatory-courses' && mandatoryTable) {

        return <section className="acl-mandatory-records" role="status" aria-label="Loading mandatory courses" aria-busy="true">
            {includeControls ? <div className="acl-mandatory-controls rounded-xl border border-border bg-card" aria-hidden="true">
                <header className="acl-mandatory-summary-line"><div><h3><BookOpen size={22} /> Mandatory courses</h3><p>Failed and unattended courses that remain mandatory for the selected term.</p></div></header>
                <div className="acl-mandatory-term"><div className="acl-records-term-skeleton"><span>Academic term</span><SkeletonLine width="75%" /></div></div>
                <div className="acl-mandatory-metrics"><div><Layers size={20} /><span>Courses</span><SkeletonLine width="2rem" /></div><div><Clock size={20} /><span>Credit hours</span><SkeletonLine width="3rem" /></div></div>
                <MandatoryCoursesPendingBody />
            </div> : <MandatoryCoursesPendingBody />}
        </section>;
    }

    if (studentSection === 'mandatory-courses' && refined) {
        const rows = <div className="coordinator-advising-mandatory-grid" aria-hidden="true">
            {Array.from({ length: 4 }, (_, index) => <article key={index}>
                <SkeletonLine width="45%" /><SkeletonLine width="28%" />
            </article>)}
        </div>;
        return <section role="status" aria-label="Loading mandatory courses" aria-busy="true"
            className={includeControls ? "coordinator-advising-mandatory" : undefined}>
            {includeControls && <header className="coordinator-advising-mandatory-controls" aria-hidden="true">
                <h3>Mandatory courses</h3><SkeletonLine width="12rem" height={36} />
            </header>}
            {rows}
        </section>;
    }

    if (studentSection === 'mandatory-courses') {
        return <section className="academic-records-skeleton space-y-4" role="status"
            aria-label="Loading mandatory courses" aria-busy="true">
            <span className="sr-only">Loading mandatory courses</span>
            {includeControls && <div className="workspace-records-controls rounded-xl border border-border bg-card p-4 space-y-2" aria-hidden="true">
                <span className="text-sm font-medium">Academic Term</span>
                <div className="acl-records-term-skeleton"><span>Academic term</span><SkeletonLine width="75%" /></div>
            </div>}
            <div className="space-y-2" aria-hidden="true">
                <span className="font-semibold">Candidate Courses</span>
                <SkeletonLine width="7rem" />
            </div>
            <div className="grid gap-4" aria-hidden="true">
                {Array.from({ length: 3 }, (_, i) => <div key={i} className="rounded-xl border border-border bg-card p-4 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                        <div className="space-y-2"><SkeletonLine width="6rem" height={18} /><SkeletonLine width="min(17rem, 70vw)" /></div>
                        <SkeletonLine width="6rem" height={22} />
                    </div>
                    <SkeletonLine width="min(14rem, 55%)" />
                </div>)}
            </div>
        </section>;
    }

    if (studentSection === 'transcript') {
        return <TranscriptRecordsLoading includeControls={includeControls} />;
    }

    if (studentSection === 'completed' || studentSection === 'audit') {
        const completed = studentSection === 'completed';
        return <section className="academic-records-skeleton space-y-3 rounded-xl border border-border bg-card p-4"
            role="status" aria-label={completed ? 'Loading completed courses' : 'Loading remaining courses'} aria-busy="true">
            <span className="sr-only">Loading academic records</span>
            <header className="space-y-2 border-b border-border pb-3" aria-hidden="true">
                <h2 className="text-base font-semibold">{completed ? 'Completed Courses History' : 'Remaining required courses'}</h2>
                <SkeletonLine width="min(25rem, 75%)" />
            </header>
            <SkeletonTable columns={completed
                ? ['Code', 'Course Title', 'Credits', 'Grade', 'Term Completed']
                : ['Code', 'Course Title', 'Credits', 'Semester', 'Prerequisites', 'Offered Seasons']} />
            <div className="flex justify-between" aria-hidden="true"><SkeletonLine width="8rem" /><SkeletonLine width="6rem" /></div>
        </section>;
    }

    return <DirectoryResultsSkeleton rows={3} columns={courseColumns}
        loadingLabel="Loading academic records" showPagination={false} />;
}

export function AcademicRecordsError({ children, onRetry }) {
    return (
        <div role="alert" className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/10 p-4">
            <p className="text-sm font-medium text-destructive">{children}</p>
            {onRetry && (
                <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                    Try again
                </Button>
            )}
        </div>
    );
}

export function AcademicRecordsSection({ title, description, count, children, embedded = false }) {
    return (
        <section className={embedded ? "workspace-course-section" : "space-y-3 rounded-xl border border-border bg-card p-4"}>
            <header className={embedded ? undefined : "flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2"}>
                <div>
                    <h2 className="text-base font-semibold">{title}</h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
                </div>
                {count && <span className="text-xs font-medium text-muted-foreground">{count}</span>}
            </header>
            {children}
        </section>
    );
}

/** Placeholder metrics row for the Advising Student Academic Records heading. */
export function StudentRecordsMetricsLoading() {
    // Reserves the metrics row so the heading keeps its loaded height.
    return <dl className="academic-records-student-metrics" aria-hidden="true">
        <div>
            <dt>Cumulative GPA</dt>
            <dd><span className="acl-skeleton-line acl-matched-cell" style={{ width: '3ch' }} /></dd>
        </div>
        <div>
            <dt>Completed Hours</dt>
            <dd><span className="acl-skeleton-line acl-matched-cell" style={{ width: '5ch' }} /></dd>
        </div>
    </dl>;
}

const STUDENT_RECORDS_TABS = [
    { id: 'registration', label: 'Current Courses', icon: Calendar },
    { id: 'completed', label: 'Completed Courses', icon: CheckCircle2 },
    { id: 'audit', label: 'Remaining Courses', icon: BookOpen },
    { id: 'transcript', label: 'Transcript', icon: FileText },
];

/**
 * Advising Student Academic Records before its data arrives: the page's own frame,
 * heading, tabs and column wrapper. Used by the page and by the route skeleton, so the
 * route-level placeholder and the page's loading state are identical.
 */
export function AdvisingStudentRecordsLoading({ activeTab = 'registration', views = STUDENT_RECORDS_TABS, onSelectTab = () => {} }) {
    return <div className="academic-records-page academic-records-page--advising-student space-y-3 px-4 pb-4 text-foreground sm:px-8">
        <header className="academic-records-student-heading">
            <h1>Academic Records</h1>
            <StudentRecordsMetricsLoading />
        </header>
        <div className="academic-records-layout">
            <DirectoryTabs views={views} selectedId={activeTab} onSelect={onSelectTab}
                label="Academic records sections" variant="academic" />
            {/* Same column wrapper as the loaded layout. */}
            <div className="min-w-0 space-y-3">
                {activeTab === 'registration'
                    ? <StudentCurrentCoursesLoading />
                    : <AcademicRecordsLoading studentSection={activeTab} />}
            </div>
        </div>
    </div>;
}

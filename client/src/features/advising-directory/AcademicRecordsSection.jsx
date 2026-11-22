import { Button } from '@/components/ui/button';
import { DirectoryResultsSkeleton } from './DirectorySkeletons.jsx';

const courseColumns = ['Code', 'Course Title', 'Credits'];

export function AcademicRecordsLoading() {
    return (
        <DirectoryResultsSkeleton
            rows={3}
            columns={courseColumns}
            loadingLabel="Loading academic records"
            showPagination={false}
        />
    );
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

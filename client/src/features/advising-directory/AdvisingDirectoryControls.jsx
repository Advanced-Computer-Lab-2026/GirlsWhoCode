import { useId } from 'react';
import { Search, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toSentenceCase } from './presentation.js';

const filterFields = [
    ['advisorId', 'Academic Advisor'],
    ['major', 'Student Major'],
    ['advisingReason', 'Advising Reason'],
    ['workflowStatus', 'Schedule Status'],
    ['pendingRequestType', 'Pending Request'],
];
const controlClass = 'w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

export function AdvisingDirectoryControls({ state, dispatch, options = {} }) {
    const id = useId();
    const activeFilterCount = filterFields.filter(([name]) => Boolean(state.criteria[name])).length;
    const hasCriteria = Boolean(state.searchInput || state.criteria.search || activeFilterCount > 0);

    return (
        <section aria-label="Search and filter advising students" className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-5">
            {/* ── Search Input Bar ── */}
            <form
                className="space-y-2"
                role="search"
                onSubmit={(event) => {
                    event.preventDefault();
                    dispatch({ type: 'searchApplied' });
                }}
            >
                <label htmlFor={`${id}-search`} className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Search Student Directory
                </label>
                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
                        <input
                            id={`${id}-search`}
                            type="search"
                            maxLength={200}
                            placeholder="Enter student ID (e.g. 64-10001), full name, or GUC email…"
                            value={state.searchInput}
                            className={`${controlClass} pl-9`}
                            aria-describedby={`${id}-search-help`}
                            onChange={(event) => dispatch({ type: 'searchEdited', value: event.target.value })}
                        />
                    </div>
                    <Button type="submit" className="h-9 text-xs">Search</Button>
                    {(state.searchInput || state.criteria.search) && (
                        <Button
                            type="button"
                            variant="ghost"
                            className="h-9 text-xs"
                            onClick={() => dispatch({ type: 'searchCleared' })}
                        >
                            Clear
                        </Button>
                    )}
                </div>
            </form>

            {/* ── Filter Dropdowns Grid ── */}
            <fieldset className="space-y-3 pt-4 border-t border-border/70">
                <div className="flex items-center justify-between">
                    <legend className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Filter By Academic Criteria
                    </legend>
                    {activeFilterCount > 0 && (
                        <span className="rounded-md bg-primary/10 text-primary px-2 py-0.5 text-xs font-medium">
                            {activeFilterCount} active {activeFilterCount === 1 ? 'filter' : 'filters'}
                        </span>
                    )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    {filterFields.map(([name, label]) => {
                        const rawChoices = options[name];
                        const choices = name === 'advisorId' && rawChoices
                            ? [...rawChoices].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
                            : rawChoices;
                        const selected = state.criteria[name];
                        const missingSelection = selected && !choices?.some((choice) => choice.value === selected);
                        return (
                            <div key={name} className="space-y-1">
                                <label htmlFor={`${id}-${name}`} className="block text-xs font-medium text-foreground">
                                    {label}
                                </label>
                                <select
                                    id={`${id}-${name}`}
                                    className={controlClass}
                                    value={selected}
                                    disabled={!choices && !selected}
                                    onChange={(event) => dispatch({ type: 'filterChanged', name, value: event.target.value })}
                                >
                                    <option value="">All</option>
                                    {missingSelection && <option value={selected}>{toSentenceCase(selected)} (unavailable)</option>}
                                    {choices?.map((choice) => (
                                        <option key={choice.value} value={choice.value}>
                                            {['advisorId', 'major'].includes(name) ? choice.label : toSentenceCase(choice.label)}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        );
                    })}
                </div>

                {hasCriteria && (
                    <div className="pt-2 flex justify-end">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => dispatch({ type: 'criteriaCleared' })}
                            className="h-8 gap-1.5 text-xs font-medium"
                        >
                            <RotateCcw className="size-3.5 text-muted-foreground" />
                            Reset all filters
                        </Button>
                    </div>
                )}
            </fieldset>
        </section>
    );
}

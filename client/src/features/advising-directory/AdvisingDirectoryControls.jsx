import { useId } from 'react';
import { Button } from '@/components/ui/button';

const filterFields = [
    ['advisorId', 'Advisor'],
    ['major', 'Major'],
    ['advisingReason', 'Advising reason'],
    ['workflowStatus', 'Schedule status'],
    ['pendingRequestType', 'Pending request'],
];
const controlClass = 'w-full rounded-lg border border-input bg-background px-3 py-2 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

// Options come from the integration layer, never from just the visible page.
// Native feature-local controls can be replaced by the approved shared controls.
export function AdvisingDirectoryControls({ state, dispatch, options = {} }) {
    const id = useId();
    const hasCriteria = Boolean(state.searchInput || state.criteria.search || filterFields.some(([name]) => state.criteria[name]));
    return (
        <section aria-label="Search and filter advising students" className="space-y-4">
            <form className="space-y-2" role="search" onSubmit={(event) => {
                event.preventDefault();
                dispatch({ type: 'searchApplied' });
            }}>
                <label htmlFor={`${id}-search`} className="block text-sm font-medium">Search students</label>
                <div className="flex flex-wrap items-center gap-2">
                    <input id={`${id}-search`} type="search" maxLength={200} value={state.searchInput}
                        className={`${controlClass} min-w-48 flex-1`} aria-describedby={`${id}-search-help`}
                        onChange={(event) => dispatch({ type: 'searchEdited', value: event.target.value })} />
                    <Button type="submit">Search</Button>
                    <Button type="button" variant="outline" disabled={!state.searchInput && !state.criteria.search}
                        onClick={() => dispatch({ type: 'searchCleared' })}>Clear search</Button>
                </div>
                <p id={`${id}-search-help`} className="text-sm text-muted-foreground">Enter a full student number, part of a name, or part of a GUC email.</p>
            </form>
            <fieldset className="space-y-3">
                <legend className="text-sm font-medium">Filter students</legend>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {filterFields.map(([name, label]) => {
                        const choices = options[name];
                        const selected = state.criteria[name];
                        const missingSelection = selected && !choices?.some((choice) => choice.value === selected);
                        return <div key={name} className="space-y-1">
                            <label htmlFor={`${id}-${name}`} className="block text-sm">{label}</label>
                            <select id={`${id}-${name}`} className={controlClass} value={selected}
                                disabled={!choices && !selected}
                                onChange={(event) => dispatch({ type: 'filterChanged', name, value: event.target.value })}>
                                <option value="">{choices ? 'All' : 'Options unavailable'}</option>
                                {missingSelection && <option value={selected}>{selected} (unavailable)</option>}
                                {choices?.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
                            </select>
                        </div>;
                    })}
                </div>
                <Button type="button" variant="outline" disabled={!hasCriteria}
                    onClick={() => dispatch({ type: 'criteriaCleared' })}>Clear all</Button>
            </fieldset>
        </section>
    );
}

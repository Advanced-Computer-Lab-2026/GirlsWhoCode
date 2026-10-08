import { useId } from 'react';

import { Button } from '@/components/ui/button';

const controlClass =
    'w-full rounded-lg border border-input bg-background px-3 py-2 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

export function StudentDirectoryControls({
    criteria,
    options,
    optionsStatus,
    updateCriterion,
    resetFilters,
}) {
    const id = useId();

    const hasCriteria = Object.entries(criteria).some(
        ([key, value]) =>
            !['page', 'pageSize'].includes(key) &&
            value !== ''
    );

    return (
        <section
            aria-label="Search and filter students"
            className="space-y-4"
        >
            <div className="space-y-2">
                <label
                    htmlFor={`${id}-search`}
                    className="block text-sm font-medium"
                >
                    Search students
                </label>

                <input
                    id={`${id}-search`}
                    type="search"
                    maxLength={200}
                    value={criteria.search}
                    placeholder="Student number, name, or GUC email"
                    className={controlClass}
                    onChange={(event) =>
                        updateCriterion(
                            'search',
                            event.target.value
                        )
                    }
                />

                <p className="text-sm text-muted-foreground">
                    Search by student ID, full name, or GUC email.
                </p>
            </div>

            <fieldset className="space-y-3">
                <legend className="text-sm font-medium">
                    Filter students
                </legend>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <SelectFilter
                        id={`${id}-studentType`}
                        label="Student type"
                        value={criteria.studentType}
                        options={options.studentTypes}
                        disabled={optionsStatus === 'loading'}
                        onChange={(value) =>
                            updateCriterion(
                                'studentType',
                                value
                            )
                        }
                    />

                    <SelectFilter
                        id={`${id}-major`}
                        label="Major"
                        value={criteria.major}
                        options={options.majors}
                        disabled={optionsStatus === 'loading'}
                        onChange={(value) =>
                            updateCriterion(
                                'major',
                                value
                            )
                        }
                    />

                    <SelectFilter
                        id={`${id}-semester`}
                        label="Current semester"
                        value={criteria.currentSemester}
                        options={options.semesters}
                        disabled={optionsStatus === 'loading'}
                        onChange={(value) =>
                            updateCriterion(
                                'currentSemester',
                                value
                            )
                        }
                    />

                    <SelectFilter
                        id={`${id}-advisor`}
                        label="Assigned advisor"
                        value={criteria.advisorId}
                        options={options.advisors}
                        disabled={optionsStatus === 'loading'}
                        onChange={(value) =>
                            updateCriterion(
                                'advisorId',
                                value
                            )
                        }
                    />

                    <SelectFilter
                        id={`${id}-academicStanding`}
                        label="Academic standing"
                        value={criteria.academicStanding}
                        options={options.academicStandings}
                        disabled={optionsStatus === 'loading'}
                        onChange={(value) =>
                            updateCriterion(
                                'academicStanding',
                                value
                            )
                        }
                    />

                    <SelectFilter
                        id={`${id}-workflowStatus`}
                        label="Workflow status"
                        value={criteria.workflowStatus}
                        options={options.workflowStatuses}
                        disabled={optionsStatus === 'loading'}
                        onChange={(value) =>
                            updateCriterion(
                                'workflowStatus',
                                value
                            )
                        }
                    />

                    <SelectFilter
                        id={`${id}-blockingStep`}
                        label="Blocking step"
                        value={criteria.blockingStep}
                        options={options.blockingSteps}
                        disabled={optionsStatus === 'loading'}
                        onChange={(value) =>
                            updateCriterion(
                                'blockingStep',
                                value
                            )
                        }
                    />

                    <SelectFilter
                        id={`${id}-accountStatus`}
                        label="Account status"
                        value={criteria.accountStatus}
                        options={options.accountStatuses}
                        disabled={optionsStatus === 'loading'}
                        onChange={(value) =>
                            updateCriterion(
                                'accountStatus',
                                value
                            )
                        }
                    />
                </div>

                <Button
                    type="button"
                    variant="outline"
                    disabled={!hasCriteria}
                    onClick={resetFilters}
                >
                    Clear all
                </Button>
            </fieldset>
        </section>
    );
}

function SelectFilter({
    id,
    label,
    value,
    options = [],
    disabled,
    onChange,
}) {
    return (
        <div className="space-y-1">
            <label
                htmlFor={id}
                className="block text-sm"
            >
                {label}
            </label>

            <select
                id={id}
                className={controlClass}
                value={value}
                disabled={disabled}
                onChange={(event) =>
                    onChange(event.target.value)
                }
            >
                <option value="">All</option>

                {options.map((option) => (
                    <option
                        key={String(option.value)}
                        value={option.value}
                    >
                        {option.label}
                    </option>
                ))}
            </select>
        </div>
    );
}
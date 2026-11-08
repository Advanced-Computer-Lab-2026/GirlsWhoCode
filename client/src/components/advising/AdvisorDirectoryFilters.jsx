
import { Search, RotateCcw, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const FILTERS = [
  {
    key: "advisorId",
    label: "Academic Advisor",
    placeholder: "All Advisors",
  },
  {
    key: "major",
    label: "Student Major",
    placeholder: "All Majors",
  },
  {
    key: "advisingReason",
    label: "Advising Reason",
    placeholder: "All Reasons",
  },
  {
    key: "workflowStatus",
    label: "Schedule Status",
    placeholder: "All Statuses",
  },
  {
    key: "pendingRequestType",
    label: "Pending Request Type",
    placeholder: "All Types",
  },
];

function FilterSelect({
  id,
  label,
  placeholder,
  value,
  options,
  onChange,
}) {
  return (
    <div className="min-w-0 space-y-1.5">
      <label
        htmlFor={id}
        className="text-xs font-semibold text-guc-espresso"
      >
        {label}
      </label>

      <Select
        value={value || "__all__"}
        onValueChange={(next) =>
          onChange(next === "__all__" ? "" : next)
        }
      >
        <SelectTrigger
          id={id}
          className="w-full bg-white"
          aria-label={label}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>

        <SelectContent>
          <SelectItem value="__all__">
            {placeholder}
          </SelectItem>

          {options.map((option) => (
            <SelectItem
              key={option.value}
              value={String(option.value)}
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export default function AdvisorDirectoryFilters({
  search,
  filters,
  options,
  onSearchChange,
  onFilterChange,
  onApply,
  onClear,
}) {
  function submit(event) {
    event.preventDefault();
    onApply();
  }

  return (
    <form
      onSubmit={submit}
      className="rounded-2xl border border-border bg-card p-4 shadow-[0_8px_24px_rgba(45,30,32,0.06)] sm:p-5"
    >
      <div className="mb-4 flex items-center gap-2">
        <SlidersHorizontal
          size={17}
          className="text-guc-crimson"
          aria-hidden="true"
        />
        <h2 className="text-sm font-bold text-guc-espresso">
          Search Student Directory
        </h2>
      </div>

      <div className="relative mb-4">
        <Search
          size={18}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />

        <Input
          value={search}
          onChange={(event) =>
            onSearchChange(event.target.value)
          }
          placeholder="Search by student ID, full name, or GUC email..."
          aria-label="Search students"
          className="h-11 bg-white pl-10"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {FILTERS.map((filter) => (
          <FilterSelect
            key={filter.key}
            id={`advisor-filter-${filter.key}`}
            label={filter.label}
            placeholder={filter.placeholder}
            value={filters[filter.key] ?? ""}
            options={options[filter.key] ?? []}
            onChange={(value) =>
              onFilterChange(filter.key, value)
            }
          />
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
        <Button
          type="button"
          variant="ghost"
          onClick={onClear}
          className="text-guc-crimson hover:text-guc-crimson"
        >
          <RotateCcw size={15} />
          Clear Filters
        </Button>

        <Button type="submit" className="min-w-32">
          <SlidersHorizontal size={15} />
          Apply Filters
        </Button>
      </div>
    </form>
  );
}

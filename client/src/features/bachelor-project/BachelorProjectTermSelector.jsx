

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select.jsx";

export function BachelorProjectTermSelector({
  terms = [],
  termId = "",
  onChange,
  disabled = false,
}) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium">
        Bachelor Project Term
      </label>

      <Select
        value={termId}
        onValueChange={onChange}
        disabled={disabled}
      >
        <SelectTrigger className="w-full">
          <SelectValue placeholder="Select Winter or Spring" />
        </SelectTrigger>

        <SelectContent>
          {terms
            .filter(
              (term) =>
                term.season === "WINTER" ||
                term.season === "SPRING"
            )
            .map((term) => (
              <SelectItem
                key={term._id}
                value={String(term._id)}
              >
                {term.season === "WINTER" ? "Winter" : "Spring"}
                {" — "}
                {term.academicYear}
              </SelectItem>
            ))}
        </SelectContent>
      </Select>
    </div>
  );
}

import AcademicTermSelect from "../../components/ui/AcademicTermSelect.jsx";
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
  useSharedSelector = false,
}) {
  const availableTerms = terms.filter(term => term.season === "WINTER" || term.season === "SPRING");
  if (useSharedSelector) {
    return <AcademicTermSelect
      label="Bachelor Project Term"
      placeholder="Select Winter or Spring"
      terms={availableTerms.map(term => ({ ...term, _id: String(term._id) }))}
      value={termId}
      onChange={onChange}
      disabled={disabled}
    />;
  }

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
          {availableTerms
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

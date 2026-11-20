

import { useEffect, useId, useRef, useState } from "react";
import { ArrowDownUp, ChevronDown } from "lucide-react";

const defaultSortOptions = [
  { value: "student-number", label: "Student number" },
  { value: "name-asc", label: "Student Name (A–Z)" },
  { value: "name-desc", label: "Student Name (Z–A)" },
];

export default function DirectorySort({
  value = "student-number",
  onChange,
  options = defaultSortOptions,
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const sortRef = useRef(null);

  useEffect(() => {
    if (!open) return;

    function handleOutsideClick(event) {
      if (
        sortRef.current &&
        !sortRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  return (
    <div
      ref={sortRef}
      className="guc-directory-sort-container"
    >
      <button
        type="button"
        className="guc-directory-sort-button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((current) => !current)}
      >
        <ArrowDownUp size={17} />
        <span>Sort</span>
        <ChevronDown size={15} />
      </button>

      {open && (
        <div
          id={menuId}
          className="guc-directory-sort-menu"
        >
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={value === option.value}
              onClick={() => {
                onChange?.(option.value);
                setOpen(false);
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

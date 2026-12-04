
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

export default function SearchableDropdown({
  id,
  value = "",
  options = [],
  onChange,
  disabled = false,
  placeholder = "All Options",
  allowEmpty = true,
  inlineMenu = false,
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);

  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const generatedId = useId();
  const listId = `${id ?? generatedId}-list`;

  const normalizedOptions = options.map((option) =>
    typeof option === "string"
      ? { value: option, label: option }
      : option
  );

  const selectedOption = normalizedOptions.find(
    (option) => String(option.value) === String(value)
  );

  
function updatePosition() {
  if (!triggerRef.current) return;

  const rect = triggerRef.current.getBoundingClientRect();

  const viewportPadding = 12;
  const width = rect.width;

  const left = Math.max(
    viewportPadding,
    Math.min(
      rect.left,
      window.innerWidth - width - viewportPadding
    )
  );

  setPosition({
    top: rect.bottom + 5,
    left,
    width,
    availableHeight: Math.max(
      80,
      window.innerHeight - rect.bottom - 16
    ),
  });
}


  useEffect(() => {
    if (!open) return;

    updatePosition();

    function handleOutsideClick(event) {
      const clickedTrigger =
        triggerRef.current?.contains(event.target);

      const clickedMenu =
        menuRef.current?.contains(event.target);

      if (!clickedTrigger && !clickedMenu) {
        setOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    function handleScroll(event) {
      if (menuRef.current?.contains(event.target)) {
        return;
      }

      updatePosition();
    }

    document.addEventListener(
      "pointerdown",
      handleOutsideClick
    );

    document.addEventListener(
      "keydown",
      handleEscape
    );

    window.addEventListener(
      "resize",
      updatePosition
    );

    window.addEventListener(
      "scroll",
      handleScroll,
      true
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick
      );

      document.removeEventListener(
        "keydown",
        handleEscape
      );

      window.removeEventListener(
        "resize",
        updatePosition
      );

      window.removeEventListener(
        "scroll",
        handleScroll,
        true
      );
    };
  }, [open]);

  function selectOption(nextValue) {
    onChange?.(nextValue);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function toggleDropdown() {
    if (disabled) return;

    if (!open) {
      updatePosition();
    }

    setOpen((current) => !current);
  }

  const renderMenu = menu => inlineMenu ? menu : createPortal(menu, document.body);

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        className={`guc-course-dropdown-trigger ${
          open
            ? "guc-course-dropdown-trigger--open"
            : ""
        }`}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-haspopup="listbox"
        onClick={toggleDropdown}
      >
        <span className="guc-course-dropdown-selected">
          {selectedOption?.label ??
            (value
              ? `${value} (unavailable)`
              : placeholder)}
        </span>

        <ChevronDown
          size={15}
          aria-hidden="true"
          className={
            open
              ? "guc-course-dropdown-chevron--open"
              : ""
          }
        />
      </button>

      {open &&
        position &&
        renderMenu(
          <div
            ref={menuRef}
            id={listId}
            data-filter-dropdown-portal
            role="listbox"
            aria-label={placeholder}
            className="guc-course-dropdown-menu guc-course-dropdown-menu--portal"
            style={inlineMenu ? { position: "static", width: "100%", maxHeight: 180, overflowY: "auto" } : {
              top: position.top,
              left: position.left,
              width: position.width,
              maxHeight: Math.min(
                240,
                position.availableHeight
              ),
            }}
          >
            {allowEmpty && (
              <button
                type="button"
                role="option"
                aria-selected={!value}
                className={`guc-course-dropdown-option ${
                  !value
                    ? "guc-course-dropdown-option--selected"
                    : ""
                }`}
                onClick={() => selectOption("")}
              >
                <span>{placeholder}</span>

                {!value && (
                  <Check size={15} aria-hidden="true" />
                )}
              </button>
            )}

            {normalizedOptions.map((option) => {
              const selected =
                String(value) === String(option.value);

              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`guc-course-dropdown-option ${
                    selected
                      ? "guc-course-dropdown-option--selected"
                      : ""
                  }`}
                  onClick={() =>
                    selectOption(option.value)
                  }
                >
                  <span>{option.label}</span>

                  {selected && (
                    <Check
                      size={15}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
    </>
  );
}

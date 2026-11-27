import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ClipboardList, Info, X } from "lucide-react";

// ACL CONTEXT NOTE: HOVER + KEYBOARD
const NOTE_WIDTH = 350;
const SCREEN_MARGIN = 16;
const GAP = 8;
const HOVER_EXIT_DELAY_MS = 180;

function getPosition(trigger, compact) {
  const rect = trigger.getBoundingClientRect();
  const panelWidth = Math.min(compact ? 320 : NOTE_WIDTH, window.innerWidth - SCREEN_MARGIN * 2);
  const left = Math.max(
    SCREEN_MARGIN,
    Math.min(compact ? rect.right - panelWidth : rect.left - 10, window.innerWidth - panelWidth - SCREEN_MARGIN),
  );
  const availableBelow = window.innerHeight - rect.bottom;
  const above = availableBelow < (compact ? 150 : 190) && rect.top > availableBelow;
  return { left, top: above ? rect.top - GAP : rect.bottom + GAP, above };
}

/**
 * Reusable contextual note. Hover or keyboard-focus the info icon to open it.
 * Click/tap also works; move onto the note to keep it open, or press Escape.
 * The portal prevents parent tables from clipping the floating note.
 */
export default function ContextNotePopover({ title = "Note", label = "View note", content, compact = false, triggerText, triggerIcon: TriggerIcon = Info, panelClassName = "" }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const closeTimerRef = useRef(null);
  const suppressFocusOpenRef = useRef(false);
  const titleId = useId();

  const cancelClose = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const showNote = useCallback(() => {
    cancelClose();
    setOpen(true);
  }, [cancelClose]);

  const scheduleClose = useCallback(() => {
    cancelClose();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
      closeTimerRef.current = null;
    }, HOVER_EXIT_DELAY_MS);
  }, [cancelClose]);

  const reposition = useCallback(() => {
    if (triggerRef.current) setPosition(getPosition(triggerRef.current, compact));
  }, [compact]);

  useLayoutEffect(() => {
    if (open) reposition();
  }, [open, reposition]);

  useEffect(() => () => cancelClose(), [cancelClose]);

  useEffect(() => {
    if (!open) return undefined;

    function isInside(target) {
      return triggerRef.current?.contains(target) || panelRef.current?.contains(target);
    }

    function onPointerDown(event) {
      if (!isInside(event.target)) {
        cancelClose();
        setOpen(false);
      }
    }

    function onFocusIn(event) {
      if (!isInside(event.target)) {
        cancelClose();
        setOpen(false);
      }
    }

    function onKeyDown(event) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      cancelClose();
      setOpen(false);
      // Focus restoration must not immediately reopen the hover note.
      suppressFocusOpenRef.current = true;
      triggerRef.current?.focus();
      suppressFocusOpenRef.current = false;
    }

    function onViewportChange() {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) {
        cancelClose();
        setOpen(false);
      } else {
        reposition();
      }
    }

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onViewportChange, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
    };
  }, [open, reposition, cancelClose]);

  function close() {
    cancelClose();
    setOpen(false);
    suppressFocusOpenRef.current = true;
    triggerRef.current?.focus();
    suppressFocusOpenRef.current = false;
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`acl-context-note__trigger${compact ? " acl-context-note__trigger--compact" : ""}${triggerText ? " student-plan-note-trigger" : ""}`}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? titleId : undefined}
        onMouseEnter={showNote}
        onMouseLeave={scheduleClose}
        onFocus={() => { if (!suppressFocusOpenRef.current) showNote(); }}
        onClick={(event) => {
          event.stopPropagation();
          showNote();
        }}
      >
        <TriggerIcon size={compact ? 14 : 16} aria-hidden="true" />
        {triggerText && <span>{triggerText}</span>}
      </button>
      {open && position && createPortal(
        <div
          ref={panelRef}
          id={titleId}
          role="dialog"
          aria-label={title}
          className={`acl-context-note${compact ? " acl-context-note--compact" : ""}${panelClassName ? ` ${panelClassName}` : ""}`}
          style={{
            position: "fixed",
            left: position.left,
            top: position.top,
            transform: position.above ? "translateY(-100%)" : undefined,
          }}
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="acl-context-note__heading">
            {!compact && <span className="acl-context-note__icon">
              <ClipboardList size={18} aria-hidden="true" />
            </span>}
            <strong>{title}</strong>
            <button
              type="button"
              className="acl-context-note__close"
              aria-label={`Close ${title.toLowerCase()}`}
              onClick={close}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <div className="acl-context-note__body">{content}</div>
        </div>,
        document.body,
      )}
    </>
  );
}

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Reusable, accessible information dialog.
 * Uses the native dialog top layer (focus containment + Escape support).
 * Content, title, subtitle and icon are provided by each caller.
 */
export default function InfoDialog({
  open,
  title,
  subtitle,
  icon,
  accent = "default",
  onClose,
  children,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const subtitleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="acl-info-dialog"
      data-accent={accent}
      aria-labelledby={titleId}
      aria-describedby={subtitle ? subtitleId : undefined}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div className="acl-info-dialog__panel">
        <header className="acl-info-dialog__header">
          {icon && <span className="acl-info-dialog__icon" aria-hidden="true">{icon}</span>}
          <div className="acl-info-dialog__heading">
            <h2 id={titleId}>{title}</h2>
            {subtitle && <p id={subtitleId}>{subtitle}</p>}
          </div>
          <button type="button" className="acl-info-dialog__x" aria-label="Close dialog" onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div className="acl-info-dialog__body">{children}</div>
        <footer className="acl-info-dialog__footer">
          <Button type="button" className="acl-info-dialog__close" onClick={onClose}>Close</Button>
        </footer>
      </div>
    </dialog>
  );
}

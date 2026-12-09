import { AlertTriangle, X } from 'lucide-react';

export function StaffConfirmModal({
  open,
  title,
  description,
  consequences = [],
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  busy = false,
  onConfirm,
  onCancel,
}) {
  if (!open) return null;

  const isDanger = tone === 'danger';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gfs-confirm-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2c201b]/50 p-4 backdrop-blur-[1px]"
      onClick={busy ? undefined : onCancel}
    >
      <div
        className="w-full max-w-md rounded-xl border border-[#b89c79] bg-[#fffdf7] shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div
          className={`flex items-start justify-between gap-3 rounded-t-xl border-b px-5 py-4 ${
            isDanger
              ? 'border-[#d59a97] bg-[#fae9e7]'
              : 'border-[#cfa04e] bg-[#fdf3d9]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              size={18}
              className={`mt-0.5 shrink-0 ${isDanger ? 'text-[#8f3532]' : 'text-[#8a5a14]'}`}
            />
            <h3 id="gfs-confirm-title" className="text-base font-bold text-[#2c201b]">
              {title}
            </h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="rounded p-1 text-[#5a4336] hover:bg-[#2c201b]/10 disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4 text-sm text-[#5a4336]">
          <p>{description}</p>
          {consequences.length > 0 && (
            <ul className="space-y-1.5 rounded-lg border border-[#d8c7ae] bg-[#fff8ea] px-3.5 py-2.5 text-xs text-[#2c201b]">
              {consequences.map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#6d4432]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 rounded-b-xl border-t border-[#d8c7ae] bg-[#f8efe0] px-5 py-3">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="gfs-btn-secondary px-3.5 py-1.5 text-xs"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`px-3.5 py-1.5 text-xs disabled:opacity-60 ${
              isDanger ? 'gfs-btn-danger' : 'gfs-btn-wood'
            }`}
          >
            {busy ? 'Processing…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

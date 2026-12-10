import { AlertTriangle } from 'lucide-react';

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2c201b]/55 p-4"
      onClick={busy ? undefined : onCancel}
    >
      <div
        className="w-full max-w-md border-[3px] border-[#5b3d2e] bg-[#fffdf7] shadow-[7px_7px_0_#7c513b]"
        onClick={(event) => event.stopPropagation()}
      >
        <div
          className={`flex items-start justify-between gap-3 border-b-2 border-[#5b3d2e] px-5 py-3.5 ${
            isDanger ? 'bg-[#b35450] text-[#fffaf0]' : 'bg-[#7c513b] text-[#fffaf0]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-[#f2ca7e]" />
            <h3 id="gfs-confirm-title" className="text-base font-bold text-[#fffaf0]">
              {title}
            </h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="border-2 border-[#322118]/40 bg-[#fffaf0] px-2 py-0.5 text-xs font-bold text-[#322118] shadow-[2px_2px_0_rgba(44,32,27,0.3)] hover:bg-[#f2ca7e] disabled:opacity-50"
          >
            ×
          </button>
        </div>

        <div className="space-y-3 px-5 py-4 text-sm text-[#4a3226]">
          <p>{description}</p>
          {consequences.length > 0 && (
            <ul className="space-y-1.5 border-2 border-[#d6c2a5] border-l-[4px] border-l-[#c96436] bg-[#fdf6ea] px-3.5 py-2.5 text-xs text-[#322118]">
              {consequences.map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 bg-[#c96436]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t-2 border-[#d6c2a5] bg-[#f5ebd9] px-5 py-3">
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
              isDanger ? 'gfs-btn-danger' : 'gfs-btn-terracotta'
            }`}
          >
            {busy ? 'Processing…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

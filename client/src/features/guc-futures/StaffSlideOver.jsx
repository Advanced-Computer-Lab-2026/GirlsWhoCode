import { useEffect } from 'react';

export function StaffSlideOver({
  open,
  title,
  subtitle,
  onClose,
  wide = false,
  mode = 'drawer',
  error,
  children,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isModal = mode === 'modal';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className={`fixed inset-0 z-50 flex bg-[#2c201b]/55 ${
        isModal ? 'items-center justify-center p-4' : 'justify-end'
      }`}
      onClick={onClose}
    >
      <div
        className={
          isModal
            ? `flex max-h-[90vh] w-full flex-col overflow-hidden border-[3px] border-[#5b3d2e] bg-[#fffdf7] shadow-[6px_6px_0_#7c513b] ${
                wide ? 'max-w-2xl' : 'max-w-lg'
              }`
            : `flex h-full w-full flex-col border-l-[3px] border-[#5b3d2e] bg-[#fffdf7] shadow-[-7px_0_0_#7c513b] ${
                wide ? 'max-w-3xl' : 'max-w-xl'
              }`
        }
        onClick={(event) => event.stopPropagation()}
      >
        {/* Matches student PreparationTicket / FutureSimulatorModal sage header */}
        <div className="flex items-start justify-between gap-4 border-b-2 border-[#5b3d2e] bg-[#5d7357] px-5 py-3.5 sm:px-6">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[#fffaf0]">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-[#eef4ec]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="shrink-0 border-2 border-[#3f523a] bg-[#fffaf0] px-3 py-1 text-xs font-bold text-[#322118] shadow-[2px_2px_0_#3f523a] transition hover:bg-[#f2ca7e]"
          >
            Close ×
          </button>
        </div>

        {error && <p role="alert" className="m-4 border-2 border-rose-700 bg-rose-50 px-3 py-2 text-sm text-rose-900">{error}</p>}
        <div className="flex-1 overflow-y-auto bg-[#fffdf7] px-5 py-5 sm:px-6">
          {children}
        </div>
      </div>
    </div>
  );
}

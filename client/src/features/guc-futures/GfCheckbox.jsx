/**
 * GfCheckbox — styled checkbox matching the GUC Futures pixel-art palette.
 * Replaces the browser-default checkbox everywhere in the feature.
 *
 * Usage:
 *   <GfCheckbox checked={value} onChange={(e) => setValue(e.target.checked)} />
 */
export function GfCheckbox({ checked, onChange, id, disabled = false, className = '' }) {
  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center ${className}`}>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
      <span
        aria-hidden="true"
        className={`flex h-[18px] w-[18px] items-center justify-center border-2 transition-colors duration-100 ${
          checked
            ? 'border-[#5b3d2e] bg-[#654431]'
            : 'border-[#8b5e43] bg-[#fffdf7]'
        } ${disabled ? 'opacity-50' : ''}`}
      >
        {checked && (
          <svg viewBox="0 0 10 8" aria-hidden="true" className="h-2.5 w-2.5 text-[#f2ca7e]">
            <path
              d="M1 4l3 3 5-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </span>
    </span>
  );
}

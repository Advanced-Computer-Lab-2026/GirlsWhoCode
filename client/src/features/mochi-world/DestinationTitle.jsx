// One compact title row shared by the Study desk, Play and Keepsakes
// destinations: a heading with a one-line subtitle, and the destination's
// own view switch on the right.
export default function DestinationTitle({ title, subtitle, children }) {
    return (
        <header className="mochi-dest-title">
            <div className="min-w-0">
                <h2>{title}</h2>
                {subtitle && <p>{subtitle}</p>}
            </div>
            {children}
        </header>
    );
}

// Two or three mutually exclusive views of one destination.
export function ViewSwitch({ label, options, value, onChange }) {
    return (
        <div className="mochi-dest-switch" role="group" aria-label={label}>
            {options.map(([id, text, Icon]) => (
                <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>
                    {Icon && <Icon aria-hidden="true" />}<span>{text}</span>
                </button>
            ))}
        </div>
    );
}

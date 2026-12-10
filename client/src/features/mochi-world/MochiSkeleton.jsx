import './mochi-transitions.css';

// Loading placeholders shaped like the content they stand in for, so nothing
// jumps when data arrives. Purely decorative: one polite status for screen readers.
const Block = ({ className = '', style }) => <span className={`mochi-skel ${className}`} style={style} aria-hidden="true" />;

const Lines = ({ count = 3, widths = ['92%', '74%', '83%', '61%'] }) => (
    <span className="mochi-skel-lines" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => <Block key={i} className="mochi-skel--line" style={{ width: widths[i % widths.length] }} />)}
    </span>
);

const Panel = ({ lines = 3, tall = false }) => (
    <span className={`mochi-skel-panel${tall ? ' mochi-skel-panel--tall' : ''}`} aria-hidden="true">
        <Block className="mochi-skel--title" />
        <Lines count={lines} />
    </span>
);

const layouts = {
    // My room and the café: the painted scene with its side rail.
    scene: () => <div className="mochi-skel-scene"><Block className="mochi-skel--art" /><span className="mochi-skel-rail"><Panel lines={4} /><Panel lines={2} /></span></div>,
    // Learning library: a shelf of book spines.
    shelf: () => <div className="mochi-skel-shelf">{Array.from({ length: 9 }, (_, i) => <Block key={i} className="mochi-skel--spine" style={{ height: `${70 + (i * 37) % 30}%` }} />)}</div>,
    // Relaxation: the game picker cards.
    games: () => <div className="mochi-skel-cards">{Array.from({ length: 3 }, (_, i) => <span key={i} className="mochi-skel-card"><Block className="mochi-skel--thumb" /><Lines count={2} /></span>)}</div>,
    // Journal pages, planner and other list panels.
    panel: () => <Panel lines={4} />,
    // Inside an existing panel: just text lines.
    lines: () => <Lines count={3} />,
    // The café scene alone, while its map loads.
    art: () => <Block className="mochi-skel--art" />,
    list: () => <span className="mochi-skel-list">{Array.from({ length: 4 }, (_, i) => <span key={i} className="mochi-skel-row"><Block className="mochi-skel--avatar" /><Lines count={2} /></span>)}</span>,
    stats: () => <span className="mochi-skel-stats"><span className="mochi-skel-tiles">{Array.from({ length: 4 }, (_, i) => <Block key={i} className="mochi-skel--tile" />)}</span><span className="mochi-skel-bars">{Array.from({ length: 7 }, (_, i) => <Block key={i} className="mochi-skel--bar" style={{ height: `${30 + (i * 29) % 65}%` }} />)}</span></span>,
};

export default function MochiSkeleton({ variant = 'panel', label = 'Loading' }) {
    const Layout = layouts[variant] ?? layouts.panel;
    return <div className="mochi-skeleton" role="status" aria-live="polite" aria-label={label} data-variant={variant}><Layout /></div>;
}

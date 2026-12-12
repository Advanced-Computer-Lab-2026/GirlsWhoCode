import { Coffee } from 'lucide-react';
import './mochi-transitions.css';

// Loading placeholders shaped like the content they stand in for, so nothing
// changes layout when data arrives. They are still (no shimmer or entrance
// motion); where a destination has a painted environment, the painting itself
// is shown. One polite status names what is loading for screen readers.
const Block = ({ className = '', style }) => <span className={`mochi-skel ${className}`} style={style} aria-hidden="true" />;

const Lines = ({ count = 3, widths = ['92%', '74%', '83%', '61%'] }) => (
    <span className="mochi-skel-lines" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => <Block key={i} className="mochi-skel--line" style={{ width: widths[i % widths.length] }} />)}
    </span>
);

const Panel = ({ lines = 3, className = '' }) => (
    <span className={`mochi-skel-panel ${className}`} aria-hidden="true">
        <Block className="mochi-skel--title" />
        <Lines count={lines} />
    </span>
);

// A painted environment at its own proportions, before anything is placed in it.
const Painting = ({ src, className = '' }) => (
    <span className={`mochi-skel-painting ${className}`} aria-hidden="true">
        <img src={src} alt="" draggable={false} decoding="async" />
    </span>
);

const CafeScene = () => <Painting src="/mochi-world/illustrated/painted-cafe.webp" className="mochi-skel-painting--cafe" />;

const layouts = {
    // My room: the painted room (its heading is rendered by the room itself).
    room: () => <span className="mochi-skel-room"><Painting src="/mochi-world/illustrated/painted-home.webp" className="mochi-skel-painting--room" /><Block className="mochi-skel--ribbon" /></span>,
    // The café while its code loads: the real heading above the painted café entrance.
    cafe: () => (
        <div className="mochi-cafe-workspace grid gap-3">
            <div className="mochi-heading mochi-cafe-heading">
                <div>
                    <h2 className="mochi-heading__title"><Coffee aria-hidden="true" />Study café</h2>
                    <p className="mochi-heading__text">Every table is a separate study and voice room.</p>
                </div>
            </div>
            <div className="mochi-split mochi-split--fill mochi-cafe-split" data-entered="false">
                <div className="mochi-stage min-w-0"><div className="mochi-world-frame"><div className="mochi-world-scroll"><CafeScene /></div></div></div>
            </div>
        </div>
    ),
    // The café scene alone, while its map loads.
    'cafe-scene': CafeScene,
    // Study desk, before it is known whether a focus session is open: the
    // planner's week sheet beside the goals list.
    desk: () => <div className="mochi-desk-plan mochi-skel-desk"><Panel lines={4} className="mochi-skel-desk__week" /><Panel lines={3} className="mochi-skel-desk__goals" /></div>,
    // Play: the empty game table beside the real game selector.
    game: () => <Block className="mochi-skel--game" />,
    // Learning library: a shelf of book spines.
    shelf: () => <div className="mochi-skel-shelf">{Array.from({ length: 9 }, (_, i) => <Block key={i} className="mochi-skel--spine" style={{ height: `${70 + (i * 37) % 30}%` }} />)}</div>,
    // Journal pages, planner and other list panels.
    panel: () => <Panel lines={4} />,
    // Inside an existing panel: just text lines.
    lines: () => <Lines count={3} />,
    list: () => <span className="mochi-skel-list">{Array.from({ length: 4 }, (_, i) => <span key={i} className="mochi-skel-row"><Block className="mochi-skel--avatar" /><Lines count={2} /></span>)}</span>,
    stats: () => <span className="mochi-skel-stats"><span className="mochi-skel-tiles">{Array.from({ length: 4 }, (_, i) => <Block key={i} className="mochi-skel--tile" />)}</span><span className="mochi-skel-bars">{Array.from({ length: 7 }, (_, i) => <Block key={i} className="mochi-skel--bar" style={{ height: `${30 + (i * 29) % 65}%` }} />)}</span></span>,
};

export default function MochiSkeleton({ variant = 'panel', label = 'Loading' }) {
    const Layout = layouts[variant] ?? layouts.panel;
    return (
        <div className="mochi-skeleton" data-variant={variant} aria-busy="true">
            <span className="sr-only" role="status" aria-live="polite">{label}</span>
            <Layout />
        </div>
    );
}

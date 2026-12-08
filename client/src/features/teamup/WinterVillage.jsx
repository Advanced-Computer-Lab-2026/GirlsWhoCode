import { useState } from 'react';
import { ArrowRight, Hammer, Snowflake, Store, UserRound, Users } from 'lucide-react';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
import { base, discoverPath } from './resources.js';
import globe from './village-globe.webp';
import village from './village-square.webp';

const square = `${base}#teamup-square`;
const destinations = [
    ['The Christmas Market', 'Discover Projects', discoverPath, Store, 23, 60, 25, 26],
    ['The Christmas Workshop', 'My Projects', `${base}/my-projects`, Hammer, 41, 32, 15, 23],
    ['Winter Cabins', 'My Teams', `${base}/my-teams`, Users, 80, 29, 25, 28],
    ['The Passport Office', 'My Collaboration Profile', `${base}/profile`, UserRound, 14, 81, 23, 16],
];

export default function WinterVillage() {
    const { hash, state } = useLocation();
    const navigationType = useNavigationType();
    const [skip, setSkip] = useState(false);
    const inside = hash === '#teamup-square';
    const entering = inside && state?.fromGlobe && navigationType === 'PUSH' && !skip;
    function finishEntrance() {
        if (document.activeElement?.classList.contains('village-skip')) {
            document.getElementById('teamup-square')?.focus({ preventScroll: true });
        }
        setSkip(true);
    }
    return inside ? <section className="village-square" aria-labelledby="teamup-square">
        <h1 className="sr-only" id="teamup-square" tabIndex={-1}>TeamUp Square</h1>
        <div className="village-map">
            <img className="village-map-art" src={village} alt="" decoding="async" />
            <Link className="village-return village-button" to={base}>
                <Snowflake size={15} aria-hidden="true" /> Return to the Snow Globe
            </Link>
            {entering && <div className="village-passage" onAnimationEnd={finishEntrance}>
                <img src={globe} alt="" />
                <button type="button" className="village-button village-skip" onClick={finishEntrance}>Skip entrance</button>
            </div>}
            <nav aria-label="Village destinations" className="village-destinations"><ul>{destinations.map(([name, label, href, Icon, x, y, width, height]) =>
                <li key={name} style={{ '--pin-x': `${x}%`, '--pin-y': `${y}%`, '--pin-width': `${width}%`, '--pin-height': `${height}%` }}>
                    <Link to={href}><span className="village-sign"><Icon size={17} aria-hidden="true" />
                        <span><strong>{name}</strong><small>{label}</small></span></span></Link>
                </li>)}</ul></nav>
        </div>
    </section> : <section className="village-entrance" aria-labelledby="teamup-globe">
        <div className="village-globe-object">
            <h1 className="village-engraving" id="teamup-globe" tabIndex={-1}>Mochi’s TeamUp Village</h1>
            <Link to={square} state={{ fromGlobe: true }} className="village-globe-link">
                <img src={globe} alt="" fetchPriority="high" decoding="async" />
                <span>Step Inside <ArrowRight size={16} aria-hidden="true" /></span>
            </Link>
        </div>
    </section>;
}

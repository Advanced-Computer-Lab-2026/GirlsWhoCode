import { useState } from 'react';
import { Hammer, Snowflake, Store, UserRound, Users } from 'lucide-react';
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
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
    const navigate = useNavigate();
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
            <h1 className="sr-only" id="teamup-globe" tabIndex={-1}>Mochi’s TeamUp Village</h1>
            <button type="button" className="village-globe-link" aria-label="Enter Mochi’s TeamUp Village"
                onClick={() => navigate(square, { state: { fromGlobe: true } })}>
                <img src={globe} alt="" fetchPriority="high" decoding="async" />
                <svg className="village-engraving" viewBox="0 0 1000 120" aria-hidden="true">
                    <defs>
                        <path id="village-engraving-curve" d="M 73 47 Q 500 116 927 47" />
                        <linearGradient id="village-engraving-metal" x2="0" y2="1">
                            <stop stopColor="#fff2c1" /><stop offset=".21" stopColor="#e6bb72" />
                            <stop offset=".55" stopColor="#af7432" /><stop offset=".81" stopColor="#e9bd73" />
                            <stop offset="1" stopColor="#9c6128" />
                        </linearGradient>
                        <path id="village-engraving-scroll"
                            d="M18 55 C3 38 21 20 41 36 C63 54 35 73 51 88 C73 110 143 117 184 98 C202 89 193 72 177 76 C166 78 172 87 181 83 M40 58 C22 55 19 75 32 85 M59 86 C77 79 88 92 95 103" />
                    </defs>
                    <g fill="none" stroke="#d9b770" strokeWidth="3" strokeLinecap="round">
                        <use href="#village-engraving-scroll" />
                        <use href="#village-engraving-scroll" transform="translate(1000 0) scale(-1 1)" />
                    </g>
                    <text fill="url(#village-engraving-metal)" stroke="#542e16" strokeWidth="2" paintOrder="stroke fill">
                        <textPath href="#village-engraving-curve" startOffset="50%" textAnchor="middle">Mochi’s TeamUp Village</textPath>
                    </text>
                </svg>
            </button>
        </div>
    </section>;
}

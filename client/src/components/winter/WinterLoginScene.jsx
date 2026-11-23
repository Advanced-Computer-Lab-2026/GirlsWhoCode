import { useEffect, useRef, useState } from 'react';
import { useWinterMotion } from './winterMotion.js';

const asset = (name) => `${import.meta.env.BASE_URL}winter/${name}.png`;
const poses = ['original', 'eyes', 'blink', 'closed', 'peek', 'mad', 'surprised', 'sleepy'];

function Mochi({ privacy, caps, reaction, paused, busy }) {
    const character = useRef(null);
    const eyes = useRef(null);
    const [idle, setIdle] = useState('default');
    const [poke, setPoke] = useState(false);
    const blocked = privacy || busy || Boolean(reaction);
    const mood = privacy ? (caps && !busy ? 'peek' : 'closed') : reaction || (poke ? 'mad' : blocked || paused ? 'default' : idle);

    useEffect(() => {
        poses.forEach((name) => { const image = new Image(); image.src = asset(name); });
    }, []);
    useEffect(() => {
        if (!poke) return undefined;
        const timer = setTimeout(() => setPoke(false), 2500);
        return () => clearTimeout(timer);
    }, [poke]);
    useEffect(() => {
        if (blocked || paused || poke) return undefined;
        let blinkTimer, idleTimer, flashTimer;
        let sleeping = false;
        const scheduleBlink = () => {
            blinkTimer = setTimeout(() => {
                if (sleeping) return;
                setIdle('blink');
                flashTimer = setTimeout(() => { setIdle('default'); scheduleBlink(); }, 140);
            }, 3000 + Math.random() * 3000);
        };
        const activity = () => {
            if (sleeping) { sleeping = false; setIdle('default'); scheduleBlink(); }
            clearTimeout(idleTimer);
            idleTimer = setTimeout(() => {
                sleeping = true; clearTimeout(blinkTimer); clearTimeout(flashTimer); setIdle('sleepy');
            }, 10000);
        };
        const move = (event) => {
            activity();
            const rect = character.current?.getBoundingClientRect();
            if (!rect || !eyes.current) return;
            const dx = event.clientX - rect.left - rect.width / 2;
            const dy = event.clientY - rect.top - rect.height * .42;
            const angle = Math.atan2(dy, dx), factor = Math.min(Math.hypot(dx, dy), 220) / 220;
            eyes.current.style.transform = `translate(${Math.max(Math.cos(angle) * factor * 14, -5)}px, ${Math.sin(angle) * factor * 10}px)`;
        };
        activity(); scheduleBlink();
        window.addEventListener('pointermove', move);
        window.addEventListener('keydown', activity);
        return () => {
            clearTimeout(blinkTimer); clearTimeout(idleTimer); clearTimeout(flashTimer);
            window.removeEventListener('pointermove', move); window.removeEventListener('keydown', activity);
        };
    }, [blocked, paused, poke]);
    return (
        <button ref={character} type="button" className="winter-mochi" data-mood={mood}
            aria-label="Interact with the character" disabled={blocked}
            onClick={() => { if (!paused) setPoke(true); }}>
            {poses.map((name) => (
                <img key={name} ref={name === 'eyes' ? eyes : undefined} src={asset(name)} alt="" draggable={false}
                    hidden={mood === 'default' ? !['original', 'eyes'].includes(name) : name !== mood} />
            ))}
        </button>
    );
}

export default function WinterLoginScene({ children, privacy, caps, reaction, busy, title = "Welcome back.", intro = "Sign in to your account.", variant = "login" }) {
    const [paused] = useWinterMotion();
    return (
        <main className="winter-login" data-paused={paused} data-variant={variant}>
            <section className="winter-paper" aria-labelledby="winter-title">
                <h1 id="winter-title">{title}</h1>
                <p className="winter-intro">{intro}</p>
                {children}
            </section>
            <div className="winter-room-snow" aria-hidden="true">
                {Array.from({ length: 32 }, (_, i) => <i key={i} style={{ left: `${i * 37 % 100}%`, width: `${2 + i % 3}px`, height: `${2 + i % 3}px`, animationDuration: `${5 + i % 7}s`, animationDelay: `-${i % 11}s` }}/>) }
            </div>
            <Mochi privacy={privacy} caps={caps} reaction={reaction} busy={busy} paused={paused}/>
            <div className="winter-desk" aria-hidden="true"/>
            <div className="winter-cat winter-cat-dock" data-winter-dock="desk" aria-hidden="true"/>
        </main>
    );
}

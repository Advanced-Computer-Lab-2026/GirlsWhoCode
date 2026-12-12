import { useEffect, useState } from 'react';
import { Bell, Box, Check, Gamepad2, Milk, PartyPopper, PawPrint, RotateCcw, Shuffle, Spool, Timer } from 'lucide-react';
import { Button } from '../../../components/ui/button.jsx';
import { mochiWorldApi } from '../../../api/mochiWorld.js';
import Panel from '../Panel.jsx';
import DestinationTitle from '../DestinationTitle.jsx';
import WordPuzzle from './WordPuzzle.jsx';
import { createMemoryDeck, flipCard, isSolved, memoryWon, shuffleBoard, slideTile } from './games.js';
import MochiSkeleton from '../MochiSkeleton.jsx';
import { mochiLoaders, useMochiResource } from '../mochiData.js';
import usePuzzlePicture from './usePuzzlePicture.js';

// Three relaxation games. Memory and sliding run in the browser; the daily word
// puzzle keeps its progress on the server. None of them counts as
// study time or earns rewards.
const newMemory = () => ({ deck: createMemoryDeck(), open: [], matched: new Set(), moves: 0 });
// Card faces: existing artwork where it depicts the symbol, otherwise a readable icon.
const SYMBOL_ICON = { Yarn: Spool, Fish: null, Milk, Bell, Box, Paw: PawPrint };
const SYMBOL_ART = { Fish: '/mochi-world/illustrated/food-fish-snack.png' };

const GAMES = [
    { id: 'memory', title: 'Memory match', text: 'Find every pair of cosy cat things.' },
    { id: 'puzzle', title: 'Sliding puzzle', text: 'Slide the tiles into order from 1 to 8.' },
    { id: 'words', title: 'Daily Word', text: 'Guess the daily five-letter word in six tries.' },
];

function MemoryGame() {
    const [state, setState] = useState(newMemory);
    // A mismatched pair stays visible briefly, then turns back over.
    useEffect(() => {
        if (state.open.length !== 2) return undefined;
        const timer = setTimeout(() => setState(s => ({ ...s, open: [] })), 900);
        return () => clearTimeout(timer);
    }, [state.open]);
    const won = memoryWon(state);
    return (
        <section className="mochi-game-object" aria-labelledby="mochi-memory-title">
            <h3 id="mochi-memory-title">Memory match</h3>
            <p className="mochi-game-object__hint">Turn over two cards at a time and find every pair.</p>
            <div className="mochi-memory-grid" aria-label="Memory cards" data-won={won}>
                {state.deck.map((card, i) => {
                    const shown = state.open.includes(i) || state.matched.has(card.symbol);
                    const matched = state.matched.has(card.symbol);
                    const Icon = SYMBOL_ICON[card.symbol];
                    return (
                        <button key={card.id} type="button" className="mochi-memory-piece" data-shown={shown} data-matched={matched}
                            aria-label={shown ? `Card ${i + 1}: ${card.symbol}${matched ? ', matched' : ''}` : `Card ${i + 1}: face down`}
                            aria-pressed={shown} disabled={matched}
                            onClick={() => setState(s => flipCard(s, i))}>
                            <span className="mochi-memory-piece__inner" aria-hidden="true">
                                <span className="mochi-memory-piece__back"><PawPrint /></span>
                                <span className="mochi-memory-piece__front">
                                    {SYMBOL_ART[card.symbol] ? <img src={SYMBOL_ART[card.symbol]} alt="" draggable={false} /> : Icon && <Icon />}
                                    <span>{card.symbol}</span>
                                    {matched && <Check className="mochi-memory-piece__match" />}
                                </span>
                            </span>
                        </button>
                    );
                })}
            </div>
            <div className="mochi-game-object__footer" data-done={won}>
                <p className="mochi-game-object__status" role="status">{won && <PartyPopper aria-hidden="true" />}{won ? `All pairs found in ${state.moves} moves.` : `Moves: ${state.moves} · Pairs: ${state.matched.size}/${state.deck.length / 2}`}</p>
                <Button variant="outline" size="sm" onClick={() => setState(newMemory())}><RotateCcw /> {won ? 'Play again' : 'Restart'}</Button>
            </div>
        </section>
    );
}

function SlidingPuzzle() {
    const [board, setBoard] = useState(() => shuffleBoard(3));
    const [moves, setMoves] = useState(0);
    const picture = usePuzzlePicture();
    const solved = isSolved(board);
    const gap = board.indexOf(0);
    const slide = index => {
        if (solved) return;
        const next = slideTile(board, index);
        if (next !== board) { setBoard(next); setMoves(m => m + 1); }
    };
    // Tiles keep their identity and move to their new cell, so every legal
    // move animates; the nine recessed cells stay visible underneath.
    return (
        <section className="mochi-game-object" aria-labelledby="mochi-puzzle-title">
            <h3 id="mochi-puzzle-title">Sliding puzzle</h3>
            <p className="mochi-game-object__hint">{picture.src ? `Put ${picture.name} back together. Move tiles next to the gap.` : 'Select a tile next to the gap to move it.'}</p>
            <div className="mochi-puzzle-tray" aria-label={picture.src ? `Puzzle board, a picture of ${picture.name}` : 'Puzzle board'} data-solved={solved} data-picture={Boolean(picture.src)}
                style={picture.src ? { '--puzzle-picture': `url("${picture.src}")` } : undefined}>
                {board.map((_, cell) => <span key={`cell-${cell}`} className="mochi-puzzle-tray__cell" aria-hidden="true" />)}
                {[1, 2, 3, 4, 5, 6, 7, 8].map(value => {
                    const cell = board.indexOf(value);
                    const row = Math.floor(cell / 3), col = cell % 3;
                    const movable = Math.abs(row - Math.floor(gap / 3)) + Math.abs(col - (gap % 3)) === 1;
                    // Each tile shows the slice of the picture from its solved position.
                    const home = { '--home-row': Math.floor((value - 1) / 3), '--home-col': (value - 1) % 3 };
                    return (
                        <button key={value} type="button" className="mochi-puzzle-piece" style={{ '--row': row, '--col': col, ...home }} data-movable={movable && !solved}
                            aria-label={`Tile ${value}, row ${row + 1}, column ${col + 1}${movable && !solved ? ', can move' : ''}`} onClick={() => slide(cell)}>
                            {picture.src ? <span className="mochi-puzzle-piece__number" aria-hidden="true">{value}</span> : value}
                        </button>
                    );
                })}
                {picture.src && <span className="mochi-puzzle-tray__picture" aria-hidden="true" />}
            </div>
            <div className="mochi-game-object__footer" data-done={solved}>
                <p className="mochi-game-object__status" role="status">{solved && <PartyPopper aria-hidden="true" />}{solved ? (picture.src ? `${picture.name} is back together, in ${moves} moves.` : `Solved in ${moves} moves.`) : `Moves: ${moves}`}</p>
                <Button variant="outline" size="sm" onClick={() => { setBoard(shuffleBoard(3)); setMoves(0); }}><Shuffle /> {solved ? 'Play again' : 'Shuffle'}</Button>
            </div>
        </section>
    );
}

const PLAY_TITLE = 'A little time to play';
const PLAY_NOTE = 'Games are for relaxation: they do not count as study time and do not earn rewards.';

export default function RelaxationPanel({ onOpenPlanner }) {
    // The focus session decides whether games are open. Its last known state is
    // shared with the study desk and always re-confirmed with the server; if it
    // cannot be checked, games stay available (as before).
    const sessionResource = useMochiResource('session', mochiLoaders.session(mochiWorldApi));
    const session = sessionResource.error ? null : sessionResource.confirmed ? sessionResource.value.session : undefined;
    const [game, setGame] = useState('words');

    // Until the session is known, the real selector is shown beside an empty
    // game table (no game is started that might then have to be locked).
    const pending = session === undefined;
    const [arrives] = useState(() => pending);
    // A running focus session counts as study time, so games wait until the student pauses or takes a break.
    if (session?.state === 'ACTIVE') {
        return (
            <Panel title="Relaxation" icon={Gamepad2}>
                <div className="mochi-empty"><Timer aria-hidden="true" /><strong>Your focus session is running</strong>
                    Pause it or take a break first, so game time is never counted as study time.
                    <Button className="mt-2" onClick={onOpenPlanner}>Go to Study planner</Button></div>
            </Panel>
        );
    }
    return (
        <div className="mochi-play">
            <DestinationTitle title={PLAY_TITLE}
                subtitle={`${PLAY_NOTE}${session?.state === 'BREAK' ? ' Your break timer is still running in the Study planner.' : ''}`} />
            <div className="mochi-play__layout">
                <div className="mochi-play__select" role="group" aria-label="Choose a game">
                    {GAMES.map(({ id, title, text }) => (
                        <button key={id} type="button" aria-pressed={game === id} onClick={() => setGame(id)} aria-describedby={`mochi-game-${id}-text`}>
                            <img src={`/mochi-world/illustrated/game-${id}.png`} alt="" draggable={false} />
                            <span>{title}</span>
                            <span id={`mochi-game-${id}-text`} className="sr-only">{text}</span>
                        </button>
                    ))}
                </div>
                <div className={`mochi-play__table${arrives && !pending ? ' mochi-arrive' : ''}`}>
                    {pending ? <MochiSkeleton variant="game" label="Loading games" /> : game === 'memory' ? <MemoryGame /> : game === 'puzzle' ? <SlidingPuzzle /> : <WordPuzzle />}
                </div>
            </div>
        </div>
    );
}

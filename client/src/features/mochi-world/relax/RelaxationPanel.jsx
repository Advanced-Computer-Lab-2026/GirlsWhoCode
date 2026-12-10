import { useEffect, useState } from 'react';
import { Bell, Box, Brain, Fish, Gamepad2, Milk, PawPrint, Puzzle, RotateCcw, Shuffle, Spool, Timer } from 'lucide-react';
import { Button } from '../../../components/ui/button.jsx';
import { mochiWorldApi } from '../../../api/mochiWorld.js';
import Panel from '../Panel.jsx';
import WordPuzzle from './WordPuzzle.jsx';
import { createMemoryDeck, flipCard, isSolved, memoryWon, shuffleBoard, slideTile } from './games.js';
import MochiSkeleton from '../MochiSkeleton.jsx';

// Three relaxation games. Memory and sliding run in the browser; the daily word
// puzzle keeps its progress on the server. None of them counts as
// study time or earns rewards.
const newMemory = () => ({ deck: createMemoryDeck(), open: [], matched: new Set(), moves: 0 });
const SYMBOL_ICON = { Yarn: Spool, Fish, Milk, Bell, Box, Paw: PawPrint };

const GAMES = [
    { id: 'memory', title: 'Memory match', text: 'Find every pair of cosy cat things.' },
    { id: 'puzzle', title: 'Sliding puzzle', text: 'Slide the tiles into order from 1 to 8.' },
    { id: 'words', title: 'Mochi’s Daily Word', text: 'Guess the daily five-letter word in six tries.' },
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
        <Panel className="mochi-game-play" title="Memory match" icon={Brain} subtitle="Turn over two cards at a time and find every pair."
            action={<Button variant="outline" size="sm" onClick={() => setState(newMemory())}><RotateCcw /> {won ? 'Play again' : 'Restart'}</Button>}>
            <div className="mochi-game-board grid grid-cols-4 gap-2" aria-label="Memory cards">
                {state.deck.map((card, i) => {
                    const shown = state.open.includes(i) || state.matched.has(card.symbol);
                    const Icon = SYMBOL_ICON[card.symbol];
                    return (
                        <button key={card.id} type="button" className="mochi-memory-card"
                            aria-label={shown ? `Card ${i + 1}: ${card.symbol}` : `Card ${i + 1}: face down`}
                            aria-pressed={shown} disabled={state.matched.has(card.symbol)}
                            onClick={() => setState(s => flipCard(s, i))}>
                            {shown ? <>{Icon && <Icon aria-hidden="true" />}<span>{card.symbol}</span></> : <PawPrint aria-hidden="true" />}
                        </button>
                    );
                })}
            </div>
            <p className="text-sm font-medium" role="status">{won ? `All pairs found in ${state.moves} moves.` : `Moves: ${state.moves} · Pairs: ${state.matched.size}/${state.deck.length / 2}`}</p>
        </Panel>
    );
}

function SlidingPuzzle() {
    const [board, setBoard] = useState(() => shuffleBoard(3));
    const [moves, setMoves] = useState(0);
    const solved = isSolved(board);
    const slide = index => {
        if (solved) return;
        const next = slideTile(board, index);
        if (next !== board) { setBoard(next); setMoves(m => m + 1); }
    };
    return (
        <Panel className="mochi-game-play" title="Sliding puzzle" icon={Puzzle} subtitle="Select a tile next to the gap to move it."
            action={<Button variant="outline" size="sm" onClick={() => { setBoard(shuffleBoard(3)); setMoves(0); }}><Shuffle /> {solved ? 'Play again' : 'Shuffle'}</Button>}>
            <div className="mochi-game-board mochi-game-board--puzzle grid grid-cols-3 gap-1.5" aria-label="Puzzle board">
                {board.map((value, i) => (value === 0
                    ? <div key="gap" className="mochi-puzzle-gap" aria-label="Gap" />
                    : <button key={value} type="button" className="mochi-puzzle-tile" aria-label={`Tile ${value}`} onClick={() => slide(i)}>{value}</button>))}
            </div>
            <p className="text-sm font-medium" role="status">{solved ? `Solved in ${moves} moves.` : `Moves: ${moves}`}</p>
        </Panel>
    );
}

export default function RelaxationPanel({ onOpenPlanner }) {
    const [session, setSession] = useState(undefined);
    const [game, setGame] = useState('words');
    useEffect(() => {
        let live = true;
        mochiWorldApi.activeSession().then(r => { if (live) setSession(r.session); }, () => { if (live) setSession(null); });
        return () => { live = false; };
    }, []);

    if (session === undefined) return <MochiSkeleton variant="games" label="Loading games" />;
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
        <div className="mochi-relax-workspace grid gap-3">
            <div className="mochi-heading">
                <div>
                    <h2 className="mochi-heading__title"><Gamepad2 aria-hidden="true" />Relaxation</h2>
                    <p className="mochi-heading__text">
                        Games do not count as study time and do not earn rewards.
                        {session?.state === 'BREAK' && ' Your break timer is still running in the Study planner.'}
                    </p>
                </div>
            </div>
            <div className="mochi-games-table"><div className="mochi-relax-picker grid gap-3" role="group" aria-label="Choose a game">
                {GAMES.map(({ id, title, text }) => (
                    <button key={id} type="button" className="mochi-panel mochi-game-card" aria-pressed={game === id} onClick={() => setGame(id)}>
                        <span className="mochi-game-art" data-game={id} aria-hidden="true"><img src={`/mochi-world/illustrated/game-${id}.png`} alt="" /></span>
                        <span className="grid gap-1 text-left">
                            <span className="font-semibold">{title}</span>
                            <span className="mochi-muted">{text}</span>
                        </span>
                    </button>
                ))}
            </div>
            {game === 'memory' ? <MemoryGame /> : game === 'puzzle' ? <SlidingPuzzle /> : <WordPuzzle />}
            </div>
        </div>
    );
}

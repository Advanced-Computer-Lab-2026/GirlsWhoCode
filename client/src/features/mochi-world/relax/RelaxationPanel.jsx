import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card.jsx';
import { mochiWorldApi } from '../../../api/mochiWorld.js';
import { createMemoryDeck, flipCard, isSolved, memoryWon, shuffleBoard, slideTile } from './games.js';

// Two relaxation games. Provisional, functional UI. Games run entirely in the
// browser: they never count as study time and never earn rewards.
const newMemory = () => ({ deck: createMemoryDeck(), open: [], matched: new Set(), moves: 0 });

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
        <Card>
            <CardHeader>
                <CardTitle>Memory match</CardTitle>
                <CardDescription>Turn over two cards at a time and find every pair.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
                <div className="grid max-w-sm grid-cols-4 gap-2" aria-label="Memory cards">
                    {state.deck.map((card, i) => {
                        const shown = state.open.includes(i) || state.matched.has(card.symbol);
                        return (
                            <Button key={card.id} variant={shown ? 'secondary' : 'outline'} className="h-14"
                                aria-label={shown ? `Card ${i + 1}: ${card.symbol}` : `Card ${i + 1}: face down`}
                                aria-pressed={shown} disabled={state.matched.has(card.symbol)}
                                onClick={() => setState(s => flipCard(s, i))}>
                                {shown ? card.symbol : '?'}
                            </Button>
                        );
                    })}
                </div>
                <p className="text-sm" role="status">{won ? `All pairs found in ${state.moves} moves.` : `Moves: ${state.moves} · Pairs: ${state.matched.size}/${state.deck.length / 2}`}</p>
                <Button variant="outline" size="sm" onClick={() => setState(newMemory())}>{won ? 'Play again' : 'Restart'}</Button>
            </CardContent>
        </Card>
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
        <Card>
            <CardHeader>
                <CardTitle>Sliding puzzle</CardTitle>
                <CardDescription>Slide the tiles into order from 1 to 8. Select a tile next to the gap to move it.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
                <div className="grid w-48 grid-cols-3 gap-1" aria-label="Puzzle board">
                    {board.map((value, i) => (value === 0
                        ? <div key="gap" className="h-14" aria-label="Gap" />
                        : <Button key={value} variant="outline" className="h-14 text-lg" aria-label={`Tile ${value}`}
                            onClick={() => slide(i)}>{value}</Button>))}
                </div>
                <p className="text-sm" role="status">{solved ? `Solved in ${moves} moves.` : `Moves: ${moves}`}</p>
                <Button variant="outline" size="sm" onClick={() => { setBoard(shuffleBoard(3)); setMoves(0); }}>{solved ? 'Play again' : 'Shuffle'}</Button>
            </CardContent>
        </Card>
    );
}

export default function RelaxationPanel({ onOpenPlanner }) {
    const [session, setSession] = useState(undefined);
    useEffect(() => {
        let live = true;
        mochiWorldApi.activeSession().then(r => { if (live) setSession(r.session); }, () => { if (live) setSession(null); });
        return () => { live = false; };
    }, []);

    if (session === undefined) return <p className="text-sm text-muted-foreground">Loading…</p>;
    // A running focus session counts as study time, so games wait until the student pauses or takes a break.
    if (session?.state === 'ACTIVE') {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>Relaxation</CardTitle>
                    <CardDescription>Your focus session is running. Pause it or take a break first, so game time is never counted as study time.</CardDescription>
                </CardHeader>
                <CardContent><Button onClick={onOpenPlanner}>Go to Study planner</Button></CardContent>
            </Card>
        );
    }
    return (
        <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
                Take a calm break. Games do not count as study time and do not earn rewards.
                {session?.state === 'BREAK' && ' Your break timer is still running in the Study planner.'}
            </p>
            <div className="grid gap-4 lg:grid-cols-2">
                <MemoryGame />
                <SlidingPuzzle />
            </div>
        </div>
    );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { CornerDownLeft, Delete } from 'lucide-react';
import { Button } from '../../../components/ui/button.jsx';
import { errorMessage, mochiWorldApi } from '../../../api/mochiWorld.js';
import { rememberMochi, useMochiIdentity, useMochiResource } from '../mochiData.js';

const loadPuzzle = () => mochiWorldApi.wordPuzzle();

// Daily five-letter word puzzle. The server holds the answer, checks each
// guess and keeps progress for the Cairo day. No points or rewards.
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const STATE_WORD = { correct: 'in the right place', present: 'in the word, wrong place', absent: 'not in the word' };

export default function WordPuzzle() {
    // Today's puzzle and guesses are kept between visits and re-checked with the
    // server; each guess the server confirms replaces the kept copy.
    const identity = useMochiIdentity();
    const word = useMochiResource('word', loadPuzzle);
    const puzzle = word.value ?? null;
    const setPuzzle = useCallback(next => rememberMochi(identity, 'word', next), [identity]);
    const loadFailed = Boolean(word.error);
    const [typed, setTyped] = useState('');
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const [shake, setShake] = useState(false);
    const rootRef = useRef(null);
    const boardRef = useRef(null);

    const playing = puzzle?.status === 'IN_PROGRESS';
    const submit = useCallback(async () => {
        if (!playing || busy) return;
        if (typed.length !== puzzle.wordLength) { setMessage('Not enough letters.'); setShake(true); return; }
        setBusy(true);
        try {
            const next = await mochiWorldApi.guessWord(typed);
            setPuzzle(next);
            setTyped('');
            const last = next.guesses.at(-1);
            const spoken = [...last.word].map((l, i) => `${l.toUpperCase()} ${STATE_WORD[last.result[i]]}`).join(', ');
            setMessage(next.status === 'WON' ? `Solved in ${next.guesses.length}! ${spoken}.`
                : next.status === 'LOST' ? `Out of guesses. The word was ${next.answer.toUpperCase()}.`
                    : `${spoken}. ${next.maxGuesses - next.guesses.length} guesses left.`);
        } catch (error) {
            const latest = error?.response?.data?.error?.details?.puzzle;
            if (latest) setPuzzle(latest);
            setMessage(errorMessage(error));
            setShake(true);
        } finally {
            setBusy(false);
        }
    }, [playing, busy, typed, puzzle, setPuzzle]);

    const press = useCallback(key => {
        if (!playing || busy) return;
        if (key === 'enter') { submit(); return; }
        if (key === 'back') { setTyped(t => t.slice(0, -1)); return; }
        if (/^[a-z]$/.test(key)) setTyped(t => (t.length < puzzle.wordLength ? t + key : t));
    }, [playing, busy, submit, puzzle]);

    // Focus the board when the puzzle opens, so typing goes straight into it.
    const loaded = Boolean(puzzle);
    useEffect(() => { if (loaded) boardRef.current?.focus({ preventScroll: true }); }, [loaded]);

    // Physical keyboard: letters always go to the puzzle unless a text field has
    // focus; Enter submits unless it would activate another button.
    useEffect(() => {
        const onKey = event => {
            if (!playing || busy) return;
            if (event.ctrlKey || event.metaKey || event.altKey) return;
            const target = event.target;
            // Never steal keys from text fields (planner, library, chat).
            if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT' || target?.isContentEditable) return;
            const key = event.key === 'Enter' ? 'enter' : event.key === 'Backspace' ? 'back' : event.key.toLowerCase();
            if (key === 'enter' || key === 'back' || /^[a-z]$/.test(key)) {
                // Enter on an on-screen key, or on a button outside the puzzle (other than the
                // game cards), activates that button instead of submitting the guess.
                if (key === 'enter' && target?.tagName === 'BUTTON') {
                    const onKeyboard = rootRef.current?.contains(target);
                    const onGameCard = Boolean(target.closest('[aria-label="Choose a game"]'));
                    if (onKeyboard || !onGameCard) return;
                }
                event.preventDefault();
                press(key);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [press, playing, busy]);
    useEffect(() => {
        if (!shake) return undefined;
        const timer = setTimeout(() => setShake(false), 400);
        return () => clearTimeout(timer);
    }, [shake]);

    if (!puzzle) return <section className="mochi-game-object mochi-newspaper-sheet" aria-label="Mochi’s Daily Word">
        <div className="mochi-paper-masthead"><span>The Winter Study Club</span><strong>Daily edition</strong></div>
        <div className="mochi-puzzle-loading" role={loadFailed ? 'alert' : 'status'}>
            <p>{loadFailed ? errorMessage(word.error, 'Could not load today’s puzzle.') : 'Fetching today’s puzzle…'}</p>
            {loadFailed && <><p className="mochi-muted">Your saved guesses are kept on the server. Try reconnecting, or choose another game.</p><Button variant="outline" onClick={() => { setMessage(''); word.reload(); }}>Try again</Button></>}
        </div>
    </section>;

    const rows = Array.from({ length: puzzle.maxGuesses }, (_, r) => {
        const guess = puzzle.guesses[r];
        if (guess) return { letters: [...guess.word], result: guess.result, kind: 'done' };
        if (r === puzzle.guesses.length && playing) return { letters: [...typed.padEnd(puzzle.wordLength)], result: null, kind: 'current' };
        return { letters: Array(puzzle.wordLength).fill(' '), result: null, kind: 'empty' };
    });

    return (
        <section className="mochi-game-object mochi-newspaper-sheet" aria-label="Mochi’s Daily Word">
            <div ref={rootRef} className="mochi-newspaper-content">
                <div className="mochi-paper-masthead"><span>The Winter Study Club · {puzzle.day}</span><strong>The Daily Word</strong><span>Five letters · six tries · new word at midnight Cairo time</span></div>
                <div ref={boardRef} tabIndex={0} className="mochi-word-board" role="grid" aria-label="Guesses. Type letters, Backspace to delete, Enter to guess." aria-readonly="true">
                    {rows.map((row, r) => (
                        <div key={r} role="row" className="mochi-word-row" data-shake={row.kind === 'current' && shake ? 'true' : undefined}
                            aria-label={row.kind === 'done' ? `Guess ${r + 1}` : row.kind === 'current' ? `Guess ${r + 1}, typing` : `Guess ${r + 1}, empty`}>
                            {row.letters.map((letter, i) => (
                                <span key={i} role="gridcell" className="mochi-word-cell" data-state={row.result?.[i] ?? (letter.trim() ? 'typed' : 'empty')}
                                    aria-label={letter.trim() ? `${letter.toUpperCase()}${row.result ? `, ${STATE_WORD[row.result[i]]}` : ''}` : 'blank'}>
                                    {letter.trim().toUpperCase()}
                                </span>
                            ))}
                        </div>
                    ))}
                </div>
                <p className="mochi-word-message" data-status={puzzle.status} role="status" aria-live="polite">
                    {message || (puzzle.status === 'WON' ? `Solved in ${puzzle.guesses.length}. Come back tomorrow for a new word.`
                        : puzzle.status === 'LOST' ? `The word was ${puzzle.answer.toUpperCase()}. Come back tomorrow for a new word.`
                            : 'Type a word, then press Enter.')}
                </p>
                <div className="mochi-word-keys" role="group" aria-label="On-screen keyboard">
                    {ROWS.map((row, r) => (
                        <div key={row} className="mochi-word-keyrow">
                            {r === 2 && <Button type="button" variant="outline" className="mochi-word-key mochi-word-key--wide" disabled={!playing || busy} onClick={() => press('enter')}
                                aria-label="Enter guess"><CornerDownLeft aria-hidden="true" /></Button>}
                            {[...row].map(letter => {
                                const state = puzzle.letters[letter];
                                return (
                                    <Button key={letter} type="button" variant="outline" className="mochi-word-key" data-state={state} disabled={!playing || busy}
                                        onClick={() => press(letter)} aria-label={`${letter.toUpperCase()}${state ? `, ${STATE_WORD[state]}` : ''}`}>
                                        {letter.toUpperCase()}
                                    </Button>
                                );
                            })}
                            {r === 2 && <Button type="button" variant="outline" className="mochi-word-key mochi-word-key--wide" disabled={!playing || busy} onClick={() => press('back')}
                                aria-label="Delete letter"><Delete aria-hidden="true" /></Button>}
                        </div>
                    ))}
                </div>
                <ul className="mochi-word-legend" aria-label="How tiles are marked">
                    <li><span className="mochi-word-cell" data-state="correct" aria-hidden="true">A</span>Right place</li>
                    <li><span className="mochi-word-cell" data-state="present" aria-hidden="true">B</span>In the word, wrong place</li>
                    <li><span className="mochi-word-cell" data-state="absent" aria-hidden="true">C</span>Not in the word</li>
                </ul>
            </div>
        </section>
    );
}

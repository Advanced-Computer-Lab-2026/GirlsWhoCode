import { MochiWorldError } from '../service.js';
import { cairoDateKey } from '../time.js';
import { answerFor, evaluateGuess, isValidWord, letterStates, MAX_GUESSES, WORD_LENGTH } from './puzzle.js';
import { createWordPuzzleStore } from './store.js';

const problem = (status, code, message, details) => { throw new MochiWorldError(status, code, message, details); };

// Daily word puzzle for relaxation. The answer never leaves the server until
// the puzzle is finished. Playing never awards study points, food or rewards.
export function createWordPuzzleService({ store = createWordPuzzleStore(), now = () => new Date(), answer = answerFor } = {}) {
    const present = puzzle => ({
        day: puzzle.day,
        wordLength: WORD_LENGTH,
        maxGuesses: MAX_GUESSES,
        guesses: puzzle.guesses.map(({ word, result }) => ({ word, result: [...result] })),
        status: puzzle.status,
        letters: letterStates(puzzle.guesses),
        answer: puzzle.status === 'IN_PROGRESS' ? null : answer(puzzle.day),
        version: puzzle.version,
    });

    return {
        async today(identity) {
            return present(await store.getOrCreate(identity.studentId, cairoDateKey(now())));
        },
        async guess(identity, { guess: word }) {
            const day = cairoDateKey(now());
            const puzzle = await store.getOrCreate(identity.studentId, day);
            if (puzzle.status !== 'IN_PROGRESS') problem(409, 'MOCHI_WORLD_PUZZLE_FINISHED', "Today's puzzle is finished. A new one starts tomorrow.", { puzzle: present(puzzle) });
            if (!isValidWord(word)) problem(422, 'MOCHI_WORLD_NOT_A_WORD', 'That is not in the word list.');
            const result = evaluateGuess(word, answer(day));
            const won = result.every(r => r === 'correct');
            const status = won ? 'WON' : puzzle.guesses.length + 1 >= MAX_GUESSES ? 'LOST' : 'IN_PROGRESS';
            const saved = await store.appendGuess(identity.studentId, day, puzzle.version, { word, result }, status);
            if (!saved) {
                problem(409, 'MOCHI_WORLD_PUZZLE_CHANGED', 'Your puzzle changed in another tab. It has been refreshed.',
                    { puzzle: present(await store.getOrCreate(identity.studentId, day)) });
            }
            return present(saved);
        },
    };
}

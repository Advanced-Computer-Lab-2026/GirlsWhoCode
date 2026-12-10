import { ANSWERS } from './answers.js';
import { DICTIONARY } from './dictionary.js';

// Daily five-letter word puzzle: pure rules, no I/O.
export const WORD_LENGTH = 5;
export const MAX_GUESSES = 6;
const EPOCH = Date.UTC(2026, 0, 1);
const STEP = 211; // coprime with the (prime) answer count: a full rotation before any repeat

// Answer for a Cairo calendar day ("YYYY-MM-DD"). Deterministic, so every
// student gets the same puzzle on the same day; the list stays on the server.
export function answerFor(dayKey, answers = ANSWERS) {
    const [y, m, d] = dayKey.split('-').map(Number);
    const dayNumber = Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 86_400_000);
    const index = (((dayNumber * STEP) % answers.length) + answers.length) % answers.length;
    return answers[index];
}

export const isValidWord = word => DICTIONARY.has(word);

// Standard duplicate-letter rules: exact matches first, then each remaining
// answer letter can mark at most one other guess letter as "present".
export function evaluateGuess(guess, answer) {
    const result = Array(WORD_LENGTH).fill('absent');
    const remaining = new Map();
    for (let i = 0; i < WORD_LENGTH; i += 1) {
        if (guess[i] === answer[i]) result[i] = 'correct';
        else remaining.set(answer[i], (remaining.get(answer[i]) ?? 0) + 1);
    }
    for (let i = 0; i < WORD_LENGTH; i += 1) {
        if (result[i] === 'correct') continue;
        const left = remaining.get(guess[i]) ?? 0;
        if (left > 0) {
            result[i] = 'present';
            remaining.set(guess[i], left - 1);
        }
    }
    return result;
}

// Best known state per letter, for the on-screen keyboard.
export function letterStates(guesses) {
    const rank = { absent: 0, present: 1, correct: 2 };
    const states = {};
    for (const { word, result } of guesses) {
        [...word].forEach((letter, i) => {
            if (states[letter] === undefined || rank[result[i]] > rank[states[letter]]) states[letter] = result[i];
        });
    }
    return states;
}

// Pure game logic for the relaxation games. Nothing here talks to the server:
// games never count as study time and never grant rewards.

export const MEMORY_SYMBOLS = ['Yarn', 'Fish', 'Milk', 'Bell', 'Box', 'Paw'];

// Shuffled deck of matching pairs: [{ id, symbol }].
export function createMemoryDeck(symbols = MEMORY_SYMBOLS, random = Math.random) {
    const deck = symbols.flatMap(symbol => [symbol, symbol]).map((symbol, id) => ({ id, symbol }));
    for (let i = deck.length - 1; i > 0; i -= 1) {
        const j = Math.floor(random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
}

// State: { deck, open: [index], matched: Set<symbol>, moves }.
// Returns the next state after flipping card `index`; `open` holds at most two cards.
export function flipCard(state, index) {
    const card = state.deck[index];
    if (!card || state.matched.has(card.symbol) || state.open.includes(index) || state.open.length >= 2) return state;
    const open = [...state.open, index];
    if (open.length < 2) return { ...state, open };
    const [a, b] = open.map(i => state.deck[i]);
    const matched = a.symbol === b.symbol ? new Set([...state.matched, a.symbol]) : state.matched;
    return { ...state, open: a.symbol === b.symbol ? [] : open, matched, moves: state.moves + 1 };
}

export const memoryWon = state => state.matched.size * 2 === state.deck.length;

// Sliding puzzle on a size×size board; 0 is the gap. Solved = 1..n-1 then 0.
export const solvedBoard = (size = 3) => [...Array.from({ length: size * size - 1 }, (_, i) => i + 1), 0];

export function slideTile(board, index, size = 3) {
    const gap = board.indexOf(0);
    const [r, c, gr, gc] = [Math.floor(index / size), index % size, Math.floor(gap / size), gap % size];
    if (Math.abs(r - gr) + Math.abs(c - gc) !== 1) return board;
    const next = [...board];
    [next[index], next[gap]] = [next[gap], next[index]];
    return next;
}

// Shuffle by legal moves only, so every board is solvable.
export function shuffleBoard(size = 3, moves = 80, random = Math.random) {
    let board = solvedBoard(size);
    let previous = -1;
    for (let m = 0; m < moves; m += 1) {
        const gap = board.indexOf(0);
        const options = [gap - size, gap + size, gap % size ? gap - 1 : -1, gap % size < size - 1 ? gap + 1 : -1]
            .filter(i => i >= 0 && i < board.length && i !== previous);
        const pick = options[Math.floor(random() * options.length)];
        previous = gap;
        board = slideTile(board, pick, size);
    }
    return isSolved(board) ? shuffleBoard(size, moves + 1, random) : board;
}

export const isSolved = board => board.every((value, i) => value === (i === board.length - 1 ? 0 : i + 1));

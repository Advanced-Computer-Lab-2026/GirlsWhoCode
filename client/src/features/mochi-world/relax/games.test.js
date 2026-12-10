import assert from 'node:assert/strict';
import test from 'node:test';
import { createMemoryDeck, flipCard, isSolved, memoryWon, shuffleBoard, slideTile, solvedBoard } from './games.js';

test('memory: pairs match, mismatches stay open until reset, and the game can be won', () => {
    const deck = createMemoryDeck(['A', 'B'], () => 0.5);
    let state = { deck, open: [], matched: new Set(), moves: 0 };
    const idx = symbol => deck.map((c, i) => (c.symbol === symbol ? i : -1)).filter(i => i >= 0);
    const [a1, a2] = idx('A');
    const [b1, b2] = idx('B');
    state = flipCard(flipCard(state, a1), b1);
    assert.equal(state.open.length, 2, 'mismatch stays visible');
    assert.equal(flipCard(state, a2), state, 'no third card while two are open');
    state = { ...state, open: [] };
    state = flipCard(flipCard(state, a1), a2);
    assert.ok(state.matched.has('A'));
    assert.equal(flipCard(state, a1), state, 'matched cards cannot be flipped');
    state = flipCard(flipCard(state, b1), b2);
    assert.equal(memoryWon(state), true);
    assert.equal(state.moves, 3);
});

test('sliding puzzle: only adjacent tiles move, shuffles are solvable and unsolved', () => {
    const board = solvedBoard(3);
    assert.equal(isSolved(board), true);
    assert.equal(slideTile(board, 0), board, 'non-adjacent tile does not move');
    const moved = slideTile(board, 7);
    assert.deepEqual(moved.slice(6), [7, 0, 8]);
    assert.equal(isSolved(slideTile(moved, 8)), true);
    for (let i = 0; i < 20; i += 1) {
        const shuffled = shuffleBoard(3);
        assert.equal(isSolved(shuffled), false);
        // Parity check: for odd width, solvable iff the inversion count is even.
        const tiles = shuffled.filter(Boolean);
        let inversions = 0;
        for (let x = 0; x < tiles.length; x += 1) for (let y = x + 1; y < tiles.length; y += 1) if (tiles[x] > tiles[y]) inversions += 1;
        assert.equal(inversions % 2, 0);
    }
});

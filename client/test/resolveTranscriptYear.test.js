import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveTranscriptYear } from '../src/features/academic-records/resolveTranscriptYear.js';

test('defaults to latest attended year even if the years arrive out of order', () => {
    assert.equal(resolveTranscriptYear('', ['2025/2026', '2023/2024', '2024/2025'], true), '2025/2026');
});

test('retains explicitly selected year', () => {
    assert.equal(resolveTranscriptYear('2023/2024', ['2023/2024', '2025/2026'], true), '2023/2024');
});

test('does not change staff behavior or create a year when none are available', () => {
    assert.equal(resolveTranscriptYear('', ['2024/2025'], false), '');
    assert.equal(resolveTranscriptYear('', [], true), '');
});

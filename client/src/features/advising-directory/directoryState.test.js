import test from 'node:test';
import assert from 'node:assert/strict';
import { createDirectoryState, directoryReducer as reduce } from './directoryState.js';

test('typing waits for Search; applying trims and resets the page without losing filters', () => {
    let state = reduce(createDirectoryState(), { type: 'filterChanged', name: 'major', value: 'CS' });
    state = reduce(state, { type: 'pageChanged', page: 4 });
    state = reduce(state, { type: 'searchEdited', value: '  01-01234  ' });
    assert.equal(state.criteria.search, '');
    assert.equal(state.criteria.page, 4);
    state = reduce(state, { type: 'searchApplied' });
    assert.equal(state.criteria.search, '01-01234');
    assert.equal(state.searchInput, '01-01234');
    assert.equal(state.criteria.major, 'CS');
    assert.equal(state.criteria.page, 1);
});

test('filters combine, clear individually, and clear all resets applied and draft search', () => {
    let state = createDirectoryState();
    for (const [name, value] of Object.entries({ advisorId: 'advisor-1', major: 'CS', advisingReason: 'probation', workflowStatus: 'draft', pendingRequestType: 'slot_change' })) {
        state = reduce(state, { type: 'pageChanged', page: 3 });
        state = reduce(state, { type: 'filterChanged', name, value });
        assert.equal(state.criteria.page, 1);
    }
    state = reduce(state, { type: 'filterChanged', name: 'major', value: '' });
    assert.equal(state.criteria.advisorId, 'advisor-1');
    assert.equal(state.criteria.advisingReason, 'probation');
    assert.equal(state.criteria.workflowStatus, 'draft');
    assert.equal(state.criteria.pendingRequestType, 'slot_change');
    state = reduce(state, { type: 'searchEdited', value: 'name' });
    state = reduce(state, { type: 'searchApplied' });
    state = reduce(state, { type: 'searchEdited', value: 'unsent search' });
    assert.deepEqual(reduce(state, { type: 'criteriaCleared' }), createDirectoryState());
});

test('details selection and return preserve search, filters and pagination', () => {
    let state = reduce(createDirectoryState(), { type: 'searchEdited', value: 'student@guc' });
    state = reduce(state, { type: 'searchApplied' });
    state = reduce(state, { type: 'filterChanged', name: 'major', value: 'DMET' });
    state = reduce(state, { type: 'pageChanged', page: 5 });
    const directory = state;
    state = reduce(state, { type: 'studentSelected', id: 'student-1' });
    assert.equal(state.selectedStudentId, 'student-1');
    assert.equal(state.criteria, directory.criteria);
    assert.deepEqual(reduce(state, { type: 'returnedToDirectory' }), directory);
});

test('clearing search preserves filters and invalid navigation/filter actions are ignored', () => {
    let state = reduce(createDirectoryState(), { type: 'filterChanged', name: 'major', value: 'CS' });
    state = reduce(state, { type: 'searchEdited', value: '01-0123' });
    state = reduce(state, { type: 'searchApplied' });
    state = reduce(state, { type: 'pageChanged', page: 2 });
    state = reduce(state, { type: 'searchCleared' });
    assert.equal(state.criteria.search, '');
    assert.equal(state.criteria.major, 'CS');
    assert.equal(state.criteria.page, 1);
    for (const action of [
        { type: 'pageChanged', page: 0 }, { type: 'pageChanged', page: 1.5 },
        { type: 'filterChanged', name: 'unsupportedFilter', value: 'anything' },
        { type: 'studentSelected', id: null },
    ]) assert.equal(reduce(state, action), state);
});

test('atomic filter application preserves every field and resets paging once', () => {
    let state = reduce(createDirectoryState(), { type: 'pageChanged', page: 4 });
    state = reduce(state, { type: 'filtersApplied', filters: { major: 'CS', workflowStatus: 'draft', pendingRequestType: 'slot_change', advisorId: 'a'.repeat(24) } });
    assert.equal(state.criteria.page, 1);
    assert.equal(state.criteria.major, 'CS');
    assert.equal(state.criteria.workflowStatus, 'draft');
    assert.equal(state.criteria.pendingRequestType, 'slot_change');
    assert.equal(state.criteria.advisorId, 'a'.repeat(24));
    assert.equal(reduce(state, { type: 'filtersApplied', filters: { unexpected: 'value' } }), state);
});

test('sorting is in URL state and resets page', () => {
    let state = reduce(createDirectoryState(), { type: 'pageChanged', page: 3 });
    state = reduce(state, { type: 'sortChanged', value: 'name-desc' });
    assert.equal(state.criteria.page, 1);
    assert.equal(state.criteria.sort, 'name-desc');
    assert.equal(reduce(state, { type: 'sortChanged', value: 'unknown' }), state);
});

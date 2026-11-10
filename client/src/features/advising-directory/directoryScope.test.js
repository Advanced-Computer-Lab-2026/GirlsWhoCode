import test from 'node:test';
import assert from 'node:assert/strict';
import { createDirectoryState, directoryReducer } from './directoryState.js';
import { fromAdvisorView } from './advisorView.js';

test('default shows all students and switching ownership is atomic', () => {
  let state = createDirectoryState();
  assert.equal(state.criteria.scope, 'all');
  state = directoryReducer(state, { type: 'filterChanged', name: 'major', value: 'CS' });
  state = directoryReducer(state, { type: 'pageChanged', page: 3 });
  state = directoryReducer(state, { type: 'filtersApplied', filters: { major: 'CS', ...fromAdvisorView('mine') } });
  assert.equal(state.criteria.scope, 'mine');
  assert.equal(state.criteria.advisorId, '');
  assert.equal(state.criteria.major, 'CS');
  assert.equal(state.criteria.page, 1);
  state = directoryReducer(state, { type: 'criteriaCleared' });
  assert.equal(state.criteria.scope, 'all');
});

test('choosing a specific advisor uses all-scope with advisor ID', () => {
  const id = '0123456789abcdef01234567';
  let state = directoryReducer(createDirectoryState(), { type: 'filtersApplied', filters: { ...fromAdvisorView(`advisor:${id}`), workflowStatus: 'draft' } });
  assert.equal(state.criteria.scope, 'all');
  assert.equal(state.criteria.advisorId, id);
  assert.equal(state.criteria.workflowStatus, 'draft');
  state = directoryReducer(state, { type: 'filtersApplied', filters: fromAdvisorView('mine') });
  assert.equal(state.criteria.scope, 'mine');
  assert.equal(state.criteria.advisorId, '');
});

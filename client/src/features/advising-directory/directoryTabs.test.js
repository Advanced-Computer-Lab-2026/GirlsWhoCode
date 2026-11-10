import test from 'node:test';
import assert from 'node:assert/strict';
import { directoryTabViews, activeDirectoryTab } from './directoryTabs.js';
import { createDirectoryState, directoryReducer } from './directoryState.js';

const byId = Object.fromEntries(directoryTabViews.map(tab => [tab.id, tab]));

function clickTab(state, tab) {
  return directoryReducer(state, {
    type: 'filterChanged',
    name: 'pendingRequestType',
    value: byId[tab].pendingRequestType,
  });
}

test('all three views use supported backend pending-request filters', () => {
  assert.equal(byId.all.pendingRequestType, '');
  assert.equal(byId.requests.pendingRequestType, 'any');
  assert.equal(byId.removals.pendingRequestType, 'mandatory_course_removal');
});

test('tabs reflect filter URL state including types selected from filter dropdown', () => {
  assert.equal(activeDirectoryTab(''), 'all');
  assert.equal(activeDirectoryTab('slot_change'), 'requests');
  assert.equal(activeDirectoryTab('extra_hours'), 'requests');
  assert.equal(activeDirectoryTab('exit_exam'), 'requests');
  assert.equal(activeDirectoryTab('any'), 'requests');
  assert.equal(activeDirectoryTab('mandatory_course_removal'), 'removals');
});

test('switching tabs retains major, advisor, search and sort but resets page', () => {
  let state = createDirectoryState();
  state = directoryReducer(state, {
    type: 'filtersApplied',
    filters: { major: 'CS', advisorId: 'a'.repeat(24) },
  });
  state = directoryReducer(state, { type: 'searchEdited', value: 'Yasmine' });
  state = directoryReducer(state, { type: 'searchApplied' });
  state = directoryReducer(state, { type: 'sortChanged', value: 'name-desc' });
  state = directoryReducer(state, { type: 'pageChanged', page: 3 });
  state = clickTab(state, 'requests');
  assert.equal(state.criteria.pendingRequestType, 'any');
  assert.equal(state.criteria.page, 1);
  assert.equal(state.criteria.major, 'CS');
  assert.equal(state.criteria.advisorId, 'a'.repeat(24));
  assert.equal(state.criteria.search, 'Yasmine');
  assert.equal(state.criteria.sort, 'name-desc');
  state = clickTab(state, 'removals');
  assert.equal(state.criteria.pendingRequestType, 'mandatory_course_removal');
  state = clickTab(state, 'all');
  assert.equal(state.criteria.pendingRequestType, '');
  assert.equal(state.criteria.major, 'CS');
});

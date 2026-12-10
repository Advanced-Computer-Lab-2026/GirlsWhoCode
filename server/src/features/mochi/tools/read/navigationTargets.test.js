import test from 'node:test';
import assert from 'node:assert/strict';
import { allowed, resource, navigationReferenceAllows } from './navigationTargets.js';
import { productionNavigationPath } from '../../../../../../client/src/features/mochi/cards/cardNavigation.js';
test('transcript uses advising-only academic-reader scope and an existing fixed route', () => {
    assert.equal(allowed('normal_student','MY_TRANSCRIPT'), false);
    assert.equal(allowed('advising_student','MY_TRANSCRIPT'), true);
    const nav = { target: 'MY_TRANSCRIPT', params: {} };
    assert.equal(productionNavigationPath(nav,'navigation','NORMAL_STUDENT'), null);
    assert.equal(productionNavigationPath(nav,'navigation','ADVISING_STUDENT'), '/student/academic-records?tab=transcript');
    assert.equal(productionNavigationPath({ ...nav, params: { url: 'https://example.org' } }, 'navigation','ADVISING_STUDENT'), null);
});
test('navigation provenance cannot be replayed for an unauthorized role or different destination', () => {
    const ref = { resource: resource('administrator','ADMIN_TERMS'), permission: 'role-navigation' };
    assert.equal(navigationReferenceAllows(ref,'administrator','ADMIN_TERMS'), true);
    assert.equal(navigationReferenceAllows(ref,'normal_student','ADMIN_TERMS'), false);
    assert.equal(navigationReferenceAllows(ref,'administrator','ADMIN_OFFERINGS'), false);
});

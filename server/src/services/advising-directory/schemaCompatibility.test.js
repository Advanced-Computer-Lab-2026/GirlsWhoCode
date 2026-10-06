import test from 'node:test';
import assert from 'node:assert/strict';
import { Student } from '../../models/Student.js';
import { User } from '../../models/User.js';
import { buildDirectoryPipeline } from './query.js';
import { readAdvisingDirectory } from './readDirectory.js';

test('directory search and projections use fields present in canonical models', () => {
    const pipeline = buildDirectoryPipeline({ search: '01-01234' }, {
        userCollection: User.collection.name, castId: (id) => id,
    });
    for (const clause of pipeline[3].$match.$or) {
        const field = Object.keys(clause)[0];
        const schema = field.startsWith('studentUser.') ? User.schema : Student.schema;
        assert.ok(schema.path(field.replace('studentUser.', '')), `Unknown search field: ${field}`);
    }
    for (const field of Object.keys(pipeline[1].$lookup.pipeline[0].$project)) {
        assert.ok(User.schema.path(field), `Unknown user projection: ${field}`);
    }
    const facet = pipeline.at(-1).$facet;
    for (const field of Object.keys(facet.data[0].$sort)) {
        assert.ok(Student.schema.path(field), `Unknown sort field: ${field}`);
    }
    for (const field of Object.keys(facet.data.at(-1).$project)) {
        if (['studentUser', 'advisor'].includes(field)) continue;
        assert.ok(Student.schema.path(field), `Unknown student projection: ${field}`);
    }
});

test('service rejects obsolete uppercase workflow status before querying the database', async () => {
    assert.ok(Student.schema.path('workflowStatus').enumValues.includes('draft'));
    await assert.rejects(readAdvisingDirectory({ workflowStatus: 'DRAFT' }), /Invalid workflowStatus/);
});

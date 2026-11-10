import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const controller = readFileSync(new URL('../../controllers/advisingDirectoryController.js',import.meta.url),'utf8');
const schema = readFileSync(new URL('../../validation/advisingDirectorySchemas.js',import.meta.url),'utf8');
test('my scope binds to server session advisor, never a supplied id',()=>{
 assert.match(schema, /scope: z\.enum\(\['mine', 'all'\]\)/);
 assert.match(controller, /advisorId = scope === 'mine' \? req\.user\.id : query\.advisorId/);
 assert.match(controller, /req\.user\.actor !== 'advisor'/);
});

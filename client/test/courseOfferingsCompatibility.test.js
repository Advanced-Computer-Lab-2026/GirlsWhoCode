import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

test('legacy list adapter preserves populated courses, template slots, states and pagination without changing Req23 data', async (t) => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const vite = await createServer({ root, configFile: `${root}vite.config.js`, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, logLevel: 'error' });
  t.after(() => vite.close());
  const { default: http } = await vite.ssrLoadModule('/src/api/http.js');
  const { getCourseOfferings, updateCourseOfferingPublication } = await vite.ssrLoadModule('/src/api/courseOfferings.js');
  const course = { _id: 'course-id', courseCode: 'TEST', name: 'Test course', creditHours: 3 };
  const data = [true, false].map((isPublished) => ({ _id: String(isPublished), courseId: course._id, course,
    slots: [{ _id: 'slot', type: 'LECTURE', groupNumber: 1, day: 1, startTime: '09:00', endTime: '10:00', room: 'TEST', remainingCapacity: 10 }], eligibleGroups: [{ major: 'MET', semester: 1 }], isPublished }));
  const envelope = { data, meta: { page: 1, pageSize: 100, total: 2, totalPages: 1 } };
  const signal = new AbortController().signal;
  t.mock.method(http, 'get', async (path, options) => {
    assert.equal(path, '/course-offerings'); assert.deepEqual(options, { params: { termId: 'term', page: 1, pageSize: 100 }, signal });
    return { data: envelope };
  });
  const result = await getCourseOfferings('term', 1, 100, { signal });
  assert.deepEqual(result.meta, envelope.meta);
  for (let i = 0; i < data.length; i++) {
    assert.deepEqual(result.data[i], { ...data[i], courseId: course });
    assert.equal(envelope.data[i].courseId, 'course-id');
  }
  t.mock.method(http, 'patch', async (path, body, options) => {
    assert.equal(path, '/course-offerings/offering/publication'); assert.deepEqual(body, { isPublished: true }); assert.equal(options.signal, signal);
    return { data: { data: 'published' } };
  });
  assert.deepEqual(await updateCourseOfferingPublication('offering', true, { signal }), { data: 'published' });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

test('ordinary frontend startup forwards persisted mock checkout paths without launcher flags', async () => {
  const keys = ['REQ91_MOCK_WEBSITE', 'NODE_ENV', 'GWC_LOCAL_API_PORT'];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  let vite;
  try {
    delete process.env.REQ91_MOCK_WEBSITE;
    process.env.NODE_ENV = 'development'; process.env.GWC_LOCAL_API_PORT = '5000';
    const root = fileURLToPath(new URL('../', import.meta.url));
    vite = await createServer({ root, configFile: `${root}vite.config.js`, configLoader: 'runner', envDir: false,
      logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
    assert.equal(vite.config.server.proxy['/test-provider'], 'http://127.0.0.1:5000');
    assert.equal(vite.config.server.proxy['/api'], 'http://127.0.0.1:5000');
  } finally {
    await vite?.close();
    for (const key of keys) { if (previous[key] === undefined) delete process.env[key]; else process.env[key] = previous[key]; }
  }
});

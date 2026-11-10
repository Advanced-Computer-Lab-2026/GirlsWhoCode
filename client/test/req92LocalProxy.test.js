import test from 'node:test';
import assert from 'node:assert/strict';
import process from 'node:process';
import { resolveConfig } from 'vite';
import { fileURLToPath } from 'node:url';

test('normal local workflow proxy accepts only a loopback port and overrides external API settings', async () => {
  const original = process.env.GWC_LOCAL_API_PORT;
  const root = fileURLToPath(new URL('../', import.meta.url));
  const config = () => resolveConfig({ root, configFile: `${root}vite.config.js`, configLoader: 'runner', mode: 'development', logLevel: 'silent' }, 'serve');
  try {
    process.env.GWC_LOCAL_API_PORT = '5001';
    const resolved = await config();
    assert.equal(resolved.server.proxy['/api'], 'http://127.0.0.1:5001');
    assert.equal(resolved.define['import.meta.env.VITE_API_URL'], '"/api"');
    process.env.GWC_LOCAL_API_PORT = 'https://remote.invalid';
    await assert.rejects(config(), /valid local port/);
  } finally {
    if (original === undefined) delete process.env.GWC_LOCAL_API_PORT; else process.env.GWC_LOCAL_API_PORT = original;
  }
});

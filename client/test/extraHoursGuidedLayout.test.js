import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('guided shell resets individual translation and bounds the shell independently of scrolling content', async () => {
  const css = await read('../src/index.css');
  const panel = css.slice(css.indexOf('.eh-guided-panel[data-slot="dialog-content"]'));
  assert.match(panel, /translate: none/);
  assert.match(panel, /transform: none/);
  assert.match(panel, /max-height: calc\(100dvh - 32px\)/);
  assert.match(panel, /\.eh-guided-body[^}]*overflow-y: auto[^}]*min-height: 0[^}]*flex: 1 1 0/s);
  assert.match(panel, /\.eh-guided-footer[^}]*flex: none/);
  assert.match(panel, /--primary: var\(--acl-navy, #2C435C\)/);
  assert.match(panel, /@media \(max-width: 640px\)[\s\S]*height: 100dvh/);
});

test('guided actions render into a footer outside the content; external submit keeps the real form association', async () => {
  const journey = await read('../src/features/extra-hours/ExtraHoursGuidedCreate.jsx');
  const form = await read('../src/features/extra-hours/ExtraHoursCreate.jsx');
  assert.match(journey, /<footer className="eh-guided-footer" ref={setActionsContainer}>/);
  assert.match(journey, /onBusy={onBusy} actionsContainer={actionsContainer}/);
  assert.match(journey, /scope: 'mine'[\s\S]*pageSize: 5/);
  assert.match(journey, /aria-current={step === index \+ 1 \? 'step'/);
  assert.doesNotMatch(journey, /eh-guided-secondary/);
  assert.match(form, /createPortal\(actions, actionsContainer\)/);
  assert.match(form, /type="submit" form="eh-guided-request-form"/);
  assert.match(form, /id={guided \? 'eh-guided-request-form' : undefined}/);
});

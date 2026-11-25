import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (relPath) => readFile(new URL(relPath, import.meta.url), 'utf8');

describe('Coordinator Required Note Popups & Inline Error Messages', () => {
  it('RequestDecisionDialog: displays required asterisk, enables submit when note is empty, and renders inline error below textarea', async () => {
    const src = await read('../src/components/shared/RequestDecisionDialog.jsx');

    // Required asterisk
    assert.match(src, /noteRequired\s*&&\s*<span className="action-dialog-required">\*<\/span>/, 'Has asterisk indicator for required note');

    // Submit button is NOT disabled by empty note
    assert.match(src, /disabled=\{loading\}/, 'Submit button is only disabled when loading, not when note is empty');
    assert.doesNotMatch(src, /disabled=\{loading\s*\|\|\s*\(noteRequired/, 'Submit button must not be disabled when note is empty');

    // Submission validation sets error
    assert.match(src, /if\s*\(noteRequired\s*&&\s*!trimmed\)\s*\{\s*setValidationError\(["']Please fill in this note to proceed\.["']\)/, 'Sets validation error when empty note is submitted');

    // Inline error rendered directly below textarea
    assert.match(src, /id="decision-note-error"/, 'Renders error with id="decision-note-error" below textarea');
    assert.match(src, /aria-invalid=\{Boolean\(validationError\)\}/, 'Textarea has aria-invalid when validation fails');
    assert.match(src, /aria-describedby=\{validationError \? "decision-note-error" : undefined\}/, 'Textarea is described by the inline error');

    // Typing clears error
    assert.match(src, /if\s*\(validationError\)\s*setValidationError\(["']["']\)/, 'Clears validation error when user types');
  });

  it('CoordinatorGraduationPlansPage: enables confirm button and shows inline error below response note textarea', async () => {
    const src = await read('../src/pages/CoordinatorGraduationPlansPage.jsx');

    // Required asterisk
    assert.match(src, /Coordinator Response Note[\s\S]*?<span className="text-red-500 font-bold">\*<\/span>/, 'Has asterisk for Coordinator Response Note');

    // Confirm button is NOT disabled by empty note
    assert.match(src, /disabled=\{submitting\}/, 'Confirm button is only disabled by submitting state');
    assert.doesNotMatch(src, /disabled=\{submitting\s*\|\|\s*!responseNote\.trim\(\)\}/, 'Confirm button must not be disabled when note is empty');

    // Validation sets note error
    assert.match(src, /if\s*\(!responseNote\.trim\(\)\)\s*\{\s*setNoteError\(["']Please fill in this note to proceed\.["']\)/, 'Sets noteError when empty note is confirmed');

    // Inline error rendered directly below textarea
    assert.match(src, /id="plan-note-error"/, 'Renders inline error id="plan-note-error" below textarea');
    assert.match(src, /aria-invalid=\{Boolean\(noteError\)\}/, 'Textarea has aria-invalid when noteError is present');

    // Typing clears error
    assert.match(src, /if\s*\(noteError\)\s*setNoteError\(["']["']\)/, 'Clears noteError when user types');
  });

  it('CoordinatorDecisionForm: enables submit buttons and shows inline error below response note textarea', async () => {
    const src = await read('../src/features/student-management/CoordinatorDecisionForm.jsx');

    // Required asterisk
    assert.match(src, /Response note[\s\S]*?<span className="text-red-500 font-bold">\*<\/span>/, 'Has asterisk for Response note');

    // Submit buttons NOT disabled by empty note
    assert.match(src, /disabled=\{busy\}/, 'Buttons only disabled when busy');
    assert.doesNotMatch(src, /disabled=\{busy\s*\|\|\s*!note\.trim\(\)\}/, 'Buttons must not be disabled when note is empty');

    // Validation sets error
    assert.match(src, /if\s*\(!note\.trim\(\)\)\s*\{\s*setNoteError\(["']Please fill in this note to proceed\.["']\)/, 'Sets noteError when empty note is submitted');

    // Inline error below textarea
    assert.match(src, /id="coordinator-decision-note-error"/, 'Renders inline error id="coordinator-decision-note-error" below textarea');
    assert.match(src, /aria-invalid=\{Boolean\(noteError\)\}/, 'Textarea has aria-invalid when noteError is present');
  });

  it('RemovalDecisionDialog: enables submit button and shows inline error below response note textarea', async () => {
    const src = await read('../src/components/mandatory-removals/RemovalDecisionDialog.jsx');

    // Required asterisk
    assert.match(src, /Coordinator Response Note \*/, 'Has asterisk for Coordinator Response Note');

    // Submit button NOT disabled by empty note
    assert.doesNotMatch(src, /disabled=\{loading\s*\|\|\s*!responseNote\.trim\(\)\}/, 'Submit button must not be disabled when note is empty');

    // Validation sets note error
    assert.match(src, /if\s*\(!responseNote\.trim\(\)\)\s*\{\s*setNoteError\(["']Please fill in this note to proceed\.["']\)/, 'Sets noteError when empty note is submitted');

    // Inline error below textarea
    assert.match(src, /id="removal-note-error"/, 'Renders inline error id="removal-note-error" below textarea');
    assert.match(src, /aria-invalid=\{Boolean\(noteError\)\}/, 'Textarea has aria-invalid when noteError is present');
  });

  it('DecisionForm (Extra Hours): has required asterisk, noValidate for react-hook-form error, and displays inline error below textarea', async () => {
    const src = await read('../src/features/extra-hours/DecisionForm.jsx');

    // Required asterisk
    assert.match(src, /Response note[\s\S]*?<span className="action-dialog-required text-red-500 font-bold">\*<\/span>/, 'Has asterisk for Response note');

    // noValidate on form
    assert.match(src, /<form\s+noValidate/, 'Form has noValidate so browser tooltip does not block inline message');

    // Inline error below textarea
    assert.match(src, /id="response-error"\s+role="alert"/, 'Renders inline error below textarea');
    assert.match(src, /aria-invalid=\{Boolean\(errors\.responseNote\)\}/, 'Textarea has aria-invalid when error exists');
  });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = relativePath => readFileSync(fileURLToPath(new URL(`../src/${relativePath}`, import.meta.url)), 'utf8');

// These focused source checks run without browser dependencies; manual interaction tests remain necessary.
test('Google Calendar disconnect uses the existing accessible confirmation component', () => {
  const panel = src('features/student-scheduling/CalendarSyncPanel.jsx');
  assert.doesNotMatch(panel, /window\.confirm\s*\(/);
  assert.match(panel, /<AlertDialog open=\{confirmDisconnect\}/);
  assert.match(panel, /onClick=\{doDisconnect\}/);
});

test('OAuth callback does not announce success without a verified connection status', () => {
  const panel = src('features/student-scheduling/CalendarSyncPanel.jsx');
  assert.match(panel, /callbackResult === 'connected'/);
  assert.match(panel, /data\?\.connected/);
  assert.match(panel, /connection could not be verified/);
  assert.doesNotMatch(panel, /useState\(RETURN_MESSAGES\[callbackResult\]/);
});

test('Google Calendar progress is visible independently of opening the menu', () => {
  const panel = src('features/student-scheduling/CalendarSyncPanel.jsx');
  assert.match(panel, /progressMessage/);
  assert.match(panel, /feedbackMessage/);
  assert.match(panel, /role=\{feedbackIsError \? 'alert' : 'status'\}/);
  assert.doesNotMatch(panel, /callbackResult\) setOpen\(true\)/);
});

test('The class modal is compact, while requests remain a longer history panel', () => {
  const panel = src('features/student-scheduling/SlotChangeRequestsPanel.jsx');
  assert.match(panel, /view === 'class'/);
  assert.match(panel, /max-h-\[min\(90dvh,680px\)\]/);
  assert.match(panel, /inset-y-0 right-0/);
  assert.match(panel, /getBoundingClientRect\(\)/);
  assert.doesNotMatch(panel, /window\.confirm\s*\(/);
});

test('Week/List remains an explicit choice independent of viewport width', () => {
  const week = src('components/scheduling/WeeklyTimetable.jsx');
  assert.match(week, /useState\('week'\)/);
  assert.match(week, /aria-pressed=\{view === 'week'\}/);
  assert.match(week, /aria-pressed=\{view === 'list'\}/);
  assert.match(week, /view === 'week' &&/);
  assert.match(week, /view === 'list' &&/);
  assert.match(week, /overflow-x-auto print:hidden/);
  assert.doesNotMatch(week, /Day list on compact screens|md:hidden print:hidden|hidden md:block|md:inline-flex/);
});

test('Google Calendar progress is top-centered rather than bottom-right', () => {
  const panel = src('features/student-scheduling/CalendarSyncPanel.jsx');
  assert.match(panel, /fixed left-1\/2 top-5 z-\[70\]/);
  assert.match(panel, /-translate-x-1\/2/);
  assert.doesNotMatch(panel, /fixed bottom-5 right-5/);
});

test('The callback and schedule fetch display visible loading stages', () => {
  assert.match(src('pages/StudentSchedulePage.jsx'), /Returning from Google Calendar/);
  assert.match(src('features/student-scheduling/AdvisingStudentScheduleContent.jsx'), /<WeeklyTimetableSkeleton\s*\/>/);
  const skeleton = src('components/scheduling/WeeklyTimetableSkeleton.jsx');
  assert.match(skeleton, /role="status"/);
  assert.match(skeleton, /aria-busy="true"/);
  assert.match(skeleton, /SkeletonLine/);
});

test('OAuth navigation records only a short-lived completion marker, not Google credentials', () => {
  const panel = src('features/student-scheduling/CalendarSyncPanel.jsx');
  assert.match(panel, /PENDING_GOOGLE_OAUTH_KEY/);
  assert.match(panel, /GOOGLE_OAUTH_MAX_AGE_MS = 10 \* 60 \* 1000/);
  assert.match(panel, /rememberGoogleAuthorization\(\)/);
  assert.match(panel, /forgetGoogleAuthorization\(\)/);
  assert.doesNotMatch(panel, /sessionStorage\.setItem\([^\n]*(?:token|code|verifier)/i);
});

test('Returning via browser back/forward cache triggers a fresh status check', () => {
  const panel = src('features/student-scheduling/CalendarSyncPanel.jsx');
  assert.match(panel, /addEventListener\('pagehide', onPageHide\)/);
  assert.match(panel, /addEventListener\('pageshow', onPageShow\)/);
  assert.match(panel, /setStatusRetry\(value => value \+ 1\)/);
  assert.match(panel, /returningFromGoogle/);
  assert.match(panel, /Google authorization did not complete/);
});

import { useCallback, useEffect, useRef, useState } from 'react';
import { navigationByRole, sharedNavigation } from '../layout/navigation.js';
import { JOURNEYS, JOURNEY_COPY } from '../../features/mochi/mochiJourneys.js';

// One controller for every guided journey. It only reads the page, highlights real controls
// and listens for the user's own clicks, typing and navigation. It never clicks, submits,
// pays, approves or edits anything; "Take me there" only navigates.
const STORE = 'mochi:journey';
const TICK = 400;
const MISSING_AFTER = 5_000;
const LOADING = '.guc-shell-content [aria-busy="true"], .guc-shell-content .acl-skeleton-line';
const HIGHLIGHT = 'mochi-guide-target';

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function visible(el) {
  if (!el || el.closest('[inert], [aria-hidden="true"], [hidden]')) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
}
function find(candidates) {
  for (const candidate of candidates) {
    const { selector, text } = typeof candidate === 'string' ? { selector: candidate } : candidate;
    let nodes;
    try { nodes = [...document.querySelectorAll(selector)]; } catch { continue; }
    const match = nodes.find((node) => visible(node) && (!text || node.textContent.trim().toLowerCase().includes(text.toLowerCase())));
    if (match) return match;
  }
  return null;
}
function navEntry(role, path) {
  return [...(navigationByRole[role] ?? []), ...sharedNavigation].find((item) => item.to === path);
}
/** The menu control that leads to `path`: the link itself, its collapsed group, or the mobile menu button. */
function navTarget(role, path) {
  const entry = navEntry(role, path);
  const label = entry?.label ?? 'that page';
  const link = find([`.guc-shell-sidebar a.guc-shell-nav-link[href="${path}"]`, `a.guc-shell-nav-link[href="${path}"]`]);
  if (link) return { el: link, text: JOURNEY_COPY.goTo(label) };
  if (entry?.group) {
    const group = find([{ selector: '.guc-shell-nav-group-toggle', text: entry.group }]);
    if (group) return { el: group, text: JOURNEY_COPY.goTo(`${entry.group} › ${label}`) };
  }
  const menu = find(['.guc-shell-mobile-toggle']);
  return { el: menu, text: menu ? JOURNEY_COPY.goToHidden(label) : JOURNEY_COPY.goTo(label) };
}
function readStore() {
  try { return JSON.parse(window.sessionStorage.getItem(STORE) || 'null'); } catch { return null; }
}
function writeStore(value) {
  try { if (value) window.sessionStorage.setItem(STORE, JSON.stringify(value)); else window.sessionStorage.removeItem(STORE); } catch { /* storage unavailable */ }
}

export function journeysFor(role) { return JOURNEYS[role] ?? []; }

/**
 * @returns {{ journeys, active, view, start, cancel, advance, goThere }}
 * `view` is { key, text, actions: [{id,label}], final } for the speech bubble, or null.
 */
export function useMochiJourney({ user, pathname, navigate, onFinish }) {
  const role = user?.role;
  const account = user?.id ?? user?._id ?? user?.gucEmail ?? '';
  // Restored before auth resolves; it only takes effect once the same account is signed in.
  const [active, setActive] = useState(readStore);
  const [view, setView] = useState(null);
  const run = useRef({ el: null, stepKey: '', since: 0, acted: false, viewKey: '' });
  // A journey belongs to one account and role; after sign-out or a role change it simply lapses.
  const journey = active && active.account === account && active.role === role ? journeysFor(role).find((item) => item.id === active.id) : null;
  const step = journey?.steps[active.index];

  const clearHighlight = () => { run.current.el?.classList.remove(HIGHLIGHT); run.current.el = null; };
  const persist = useCallback((next) => { setActive(next); writeStore(next); }, []);

  const cancel = useCallback(() => { clearHighlight(); persist(null); setView(null); run.current.viewKey = ''; }, [persist]);
  const finish = useCallback(() => { cancel(); onFinish?.(); }, [cancel, onFinish]);
  const advance = useCallback(() => {
    if (!active || !journey) return;
    if (active.index >= journey.steps.length - 1) { finish(); return; }
    persist({ ...active, index: active.index + 1 });
  }, [active, journey, finish, persist]);

  const start = useCallback((id) => {
    const chosen = journeysFor(role).find((item) => item.id === id);
    if (!chosen) return;
    // Start where the user already is: the first step that lives on the current page.
    const path = window.location.pathname;
    const index = Math.max(0, chosen.steps.findIndex((item) => item.at.test(path)));
    persist({ id, index, account, role });
  }, [role, account, persist]);

  const goThere = useCallback(() => { if (step?.nav) navigate(step.nav); }, [step, navigate]);

  // The user's own actions on the highlighted control.
  useEffect(() => {
    if (!step) return undefined;
    const onAct = (event) => {
      const el = run.current.el;
      if (!el || !(event.target instanceof Node) || !el.contains(event.target)) return;
      if ((event.type === 'click' && step.done.click) || (event.type === 'input' && step.done.input)) run.current.acted = true;
    };
    document.addEventListener('click', onAct, true);
    document.addEventListener('input', onAct, true);
    return () => { document.removeEventListener('click', onAct, true); document.removeEventListener('input', onAct, true); };
  }, [step]);

  // Evaluate the current step: page, loading, target, completion.
  useEffect(() => {
    if (!step) return undefined;
    const stepKey = `${active.id}:${active.index}`;
    if (run.current.stepKey !== stepKey) {
      run.current.stepKey = stepKey; run.current.since = Date.now(); run.current.entered = Date.now(); run.current.acted = false;
      window.dispatchEvent(new CustomEvent('mochi:reaction', { detail: { kind: 'guide' } }));
    }
    const show = (next, el) => {
      if (run.current.el !== el) {
        clearHighlight();
        if (el) {
          el.classList.add(HIGHLIGHT);
          const r = el.getBoundingClientRect();
          if (r.top < 70 || r.bottom > window.innerHeight - 20) el.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
        }
        run.current.el = el;
      }
      const key = `${stepKey}|${next.phase}|${next.text}`;
      if (key !== run.current.viewKey) { run.current.viewKey = key; setView({ key, ...next }); }
    };
    const evaluate = () => {
      const path = window.location.pathname;
      const done = step.done;
      // Completion (path changes count even when the step's own page has been left).
      if ((done.path && done.path.test(path)) || run.current.acted || (done.exists && find([done.exists]))) { advance(); return; }
      // The drawer or dialog this step lives in was closed: go back to the step that opens it.
      const within = step.within;
      if (within && active.index > 0 && step.at.test(path) && !within.unless?.test(path)
        && Date.now() - run.current.entered > 800 && !document.querySelector(LOADING) && !find([within.selector])) {
        persist({ ...active, index: active.index - 1 });
        return;
      }
      if (!step.at.test(path)) {
        run.current.since = Date.now();
        const nav = navTarget(role, step.nav);
        show({ phase: 'nav', text: nav.text, actions: [{ id: 'go', label: JOURNEY_COPY.takeMeThere }] }, nav.el);
        return;
      }
      const el = find(step.target);
      if (el) {
        run.current.since = Date.now();
        const actions = done === 'next' ? [{ id: 'next', label: step.final ? 'finish' : JOURNEY_COPY.next }] : [];
        show({ phase: 'target', text: step.say, actions, final: step.final }, el);
        return;
      }
      if (document.querySelector(LOADING)) { run.current.since = Date.now(); show({ phase: 'waiting', text: JOURNEY_COPY.waiting, actions: [] }, null); return; }
      if (Date.now() - run.current.since > MISSING_AFTER) show({ phase: 'missing', text: JOURNEY_COPY.missing, actions: [{ id: 'skip', label: JOURNEY_COPY.skip }] }, null);
    };
    evaluate();
    const timer = setInterval(evaluate, TICK);
    return () => clearInterval(timer);
  }, [step, active, role, pathname, advance, persist]);

  useEffect(() => () => run.current.el?.classList.remove(HIGHLIGHT), []);

  const progress = step ? { index: active.index + 1, total: journey.steps.length, label: journey.label } : null;
  return { journeys: journeysFor(role), active: Boolean(step), view: step ? view : null, progress, start, cancel, advance, goThere };
}

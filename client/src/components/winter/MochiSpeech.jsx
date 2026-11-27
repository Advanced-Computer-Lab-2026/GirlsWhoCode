import './mochi-speech.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { useAuth } from '../../context/useAuth';
import { LABELS, LINES, contextFor, isSensitiveRoute } from '../../features/mochi/mochiRegistry.js';
import { hasIntroduced, isMochiMuted, markIntroduced, setMochiMuted, useMochiMuted } from '../../features/mochi/mochiPrefs.js';
import { JOURNEY_COPY } from '../../features/mochi/mochiJourneys.js';
import { useMochiJourney } from './useMochiJourney.js';

// Speech layer for the existing persistent cat (WinterCompanion). It never moves the cat;
// it anchors one small bubble to it and reacts to real app state.
const LOADING_SELECTOR = '.guc-shell-content [aria-busy="true"], .guc-shell-content .acl-skeleton-line';
const ERROR_SELECTOR = '.guc-shell-content [role="alert"]';
const MODAL_SELECTOR = '[role="dialog"], [role="alertdialog"], dialog[open], [data-slot="dialog-content"], [data-slot="alert-dialog-content"]';
const UNSOLICITED_GAP = 20_000;     // between unsolicited comments
const DISMISS_COOLDOWN = 45_000;    // after the user closes a bubble
const LOADING_DELAYS = [3_000, 10_000, 25_000]; // at most three per loading episode
const INTRO_DELAY = 4_000;
const BUBBLE_MS = 7_000;
const GUIDE_BUBBLE_MS = 12_000;
const MENU_BUBBLE_MS = 25_000;
const JOURNEY_HOSTS = 'dialog:modal, [role="dialog"][aria-modal="true"], [role="alertdialog"], [data-slot="dialog-content"]';
const REPEAT_WINDOW = 5_000;
const REPEAT_CLICKS = 4;
const THEME_TOKENS = ['--winter-card-face', '--winter-material-border', '--winter-heading-ink', '--winter-muted-ink',
  '--winter-wheat', '--winter-action', '--winter-cream', '--winter-focus', '--winter-cat-shadow', '--font-app', '--card', '--border', '--foreground'];

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const visible = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
const catElement = () => document.querySelector('.winter-persistent-cat');
/** The cat is on screen in the workspace (not the login desk, not the passive assignment rail). */
function catAvailable() {
  const cat = catElement();
  return Boolean(cat && !cat.hidden && cat.dataset.place === 'workspace' && !cat.hasAttribute('data-assignment-rail') && visible(cat));
}
const modalOpen = () => [...document.querySelectorAll(MODAL_SELECTOR)].some(visible);

export default function MochiSpeech() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const muted = useMochiMuted();
  const journeyActive = useRef(false);
  const [bubble, setBubble] = useState(null);
  const bubbleRef = useRef(null);
  const nodeRef = useRef(null);
  const state = useRef({ quietUntil: 0, dismissedUntil: 0, clicks: [], last: {}, loadingTimers: [], loading: false, alerts: 0, highlight: null });
  const live = useRef({ pathname, user });
  const hideTimer = useRef(null);
  const account = user?.id ?? user?._id ?? user?.gucEmail ?? '';
  const role = user?.role;
  useEffect(() => { live.current = { pathname, user }; }, [pathname, user]);
  useEffect(() => { bubbleRef.current = bubble; }, [bubble]);

  const pick = useCallback((kind, list) => {
    const options = list.length > 1 ? list.filter((line) => line !== state.current.last[kind]) : list;
    const line = options[Math.floor(Math.random() * options.length)];
    state.current.last[kind] = line;
    return line;
  }, []);

  const hide = useCallback((dismissed = false) => {
    clearTimeout(hideTimer.current);
    if (dismissed) state.current.quietUntil = Math.max(state.current.quietUntil, Date.now() + DISMISS_COOLDOWN);
    setBubble(null);
  }, []);

  /** Shows one bubble. Unsolicited lines respect mute, cooldowns and sensitive workflows. */
  const say = useCallback((text, { kind, solicited = false, guide = null, allowSensitive = false, ignoreGap = false } = {}) => {
    if (!text) return false;
    const now = Date.now();
    if (!solicited) {
      if (journeyActive.current || isMochiMuted() || document.hidden || !catAvailable() || modalOpen()) return false;
      if (!allowSensitive && isSensitiveRoute(live.current.pathname)) return false;
      if (bubbleRef.current && bubbleRef.current.path === live.current.pathname) return false;
      if (now < state.current.quietUntil && !(ignoreGap && now >= state.current.dismissedUntil)) return false;
      if (!ignoreGap) state.current.quietUntil = now + UNSOLICITED_GAP;
    }
    clearTimeout(hideTimer.current);
    const next = { id: now, text, kind, guide, path: live.current.pathname };
    bubbleRef.current = next;
    setBubble(next);
    window.dispatchEvent(new CustomEvent('mochi:reaction', { detail: { kind } }));
    hideTimer.current = setTimeout(() => setBubble((current) => (current?.id === next.id ? null : current)), kind === 'menu' ? MENU_BUBBLE_MS : guide ? GUIDE_BUBBLE_MS : BUBBLE_MS);
    return true;
  }, []);

  const dismiss = useCallback(() => {
    state.current.dismissedUntil = Date.now() + DISMISS_COOLDOWN;
    hide(true);
  }, [hide]);

  // Guided journeys: one controller, declarative steps (features/mochi/mochiJourneys.js).
  const onJourneyFinish = useCallback(() => say(JOURNEY_COPY.finished, { kind: 'pet', solicited: true }), [say]);
  const journey = useMochiJourney({ user, pathname, navigate, onFinish: onJourneyFinish });
  useEffect(() => { journeyActive.current = journey.active; }, [journey.active]);
  const startJourney = (id) => { hide(); journey.start(id); };
  // A modal dialog makes the rest of the page inert, so the journey bubble moves inside it.
  const [host, setHost] = useState(null);
  useEffect(() => {
    if (!journey.active) return undefined;
    const timer = setInterval(() => {
      const top = [...document.querySelectorAll(JOURNEY_HOSTS)].filter(visible).at(-1) ?? null;
      setHost((current) => (current === top ? current : top));
    }, 300);
    return () => clearInterval(timer);
  }, [journey.active]);
  const journeyHost = journey.active && host?.isConnected && visible(host) ? host : document.body;
  const openJourneyMenu = () => say(JOURNEY_COPY.choose, { kind: 'menu', solicited: true, guide: bubble?.guide ?? null });

  const firstGuide = useCallback(() => {
    const { guides } = contextFor(live.current.pathname, live.current.user?.role);
    return guides.find((guide) => { const target = document.querySelector(guide.selector); return target && visible(target) && !target.closest('[inert], [aria-hidden="true"]'); }) ?? null;
  }, []);

  // Click-to-pet (dispatched by WinterCompanion) and repeated-click reactions.
  useEffect(() => {
    if (!user) return undefined;
    const onPet = () => {
      const now = Date.now();
      const clicks = state.current.clicks = [...state.current.clicks.filter((time) => now - time < REPEAT_WINDOW), now];
      const repeated = clicks.length >= REPEAT_CLICKS;
      say(pick(repeated ? 'repeated' : 'petting', repeated ? LINES.repeated : LINES.petting), {
        kind: repeated ? 'annoyed' : 'pet', solicited: true, guide: repeated || isSensitiveRoute(live.current.pathname) ? null : firstGuide(),
      });
    };
    const onCelebrate = () => say(pick('paymentSuccess', LINES.paymentSuccess), { kind: 'success', allowSensitive: true, ignoreGap: true });
    window.addEventListener('mochi:pet', onPet);
    window.addEventListener('mochi:celebrate', onCelebrate);
    return () => { window.removeEventListener('mochi:pet', onPet); window.removeEventListener('mochi:celebrate', onCelebrate); };
  }, [user, say, pick, firstGuide]);

  // Real loading and error states: observe the existing skeletons / aria-busy / alerts.
  useEffect(() => {
    if (!user) return undefined;
    const s = state.current;
    let scheduled = null;
    const endEpisode = () => {
      s.loadingTimers.forEach(clearTimeout);
      s.loadingTimers = [];
      s.loading = false;
      if (bubbleRef.current?.kind === 'loading') hide();
    };
    const check = () => {
      scheduled = null;
      const loading = Boolean(document.querySelector(LOADING_SELECTOR));
      if (loading && !s.loading) {
        s.loading = true;
        s.loadingTimers = LOADING_DELAYS.map((delay) => setTimeout(() => {
          if (s.loading) say(pick('loading', LINES.loading), { kind: 'loading', ignoreGap: true });
        }, delay));
      } else if (!loading && s.loading) {
        endEpisode();
      }
      const alerts = document.querySelectorAll(ERROR_SELECTOR).length;
      if (alerts > s.alerts) say(pick('error', LINES.error), { kind: 'error' });
      s.alerts = alerts;
    };
    const observer = new MutationObserver(() => { if (!scheduled) scheduled = setTimeout(check, 150); });
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-busy', 'role'] });
    s.alerts = document.querySelectorAll(ERROR_SELECTOR).length;
    check();
    return () => { observer.disconnect(); clearTimeout(scheduled); endEpisode(); };
  }, [user, say, pick, hide]);

  // Infrequent idle comments (60–120 s), occasionally role-specific.
  useEffect(() => {
    if (!user) return undefined;
    let timer;
    const schedule = () => {
      timer = setTimeout(() => {
        if (!state.current.loading) {
          const roleLines = contextFor(live.current.pathname, live.current.user?.role).roleLines;
          const useRole = roleLines.length && Math.random() < 0.3;
          say(useRole ? pick('role', roleLines) : pick('idle', LINES.idle), { kind: 'idle' });
        }
        schedule();
      }, 60_000 + Math.random() * 60_000);
    };
    schedule();
    return () => clearTimeout(timer);
  }, [user, say, pick]);

  // First visit to a page: one short introduction, never repeated for this account.
  useEffect(() => {
    if (!user) return undefined;
    const context = contextFor(pathname, role);
    if (!context.intro.length || hasIntroduced(account, context.key)) return undefined;
    let attempts = 0;
    let timer;
    const attempt = () => {
      attempts += 1;
      if (!state.current.loading && say(pick('intro', context.intro), { kind: 'intro', ignoreGap: true })) {
        markIntroduced(account, context.key);
        return;
      }
      if (attempts < 6) timer = setTimeout(attempt, 2_500);
    };
    timer = setTimeout(attempt, INTRO_DELAY);
    return () => clearTimeout(timer);
  }, [pathname, user, role, account, say, pick]);

  // Keep the bubble anchored to the moving cat; hide it whenever the cat is hidden.
  // A journey bubble stays usable when the cat is away: it docks in the corner instead.
  const shownKey = journey.active ? `journey:${journeyHost === document.body ? 'page' : 'dialog'}` : bubble?.id;
  useEffect(() => {
    if (!shownKey) return undefined;
    let raf;
    const place = () => {
      raf = requestAnimationFrame(place);
      const node = nodeRef.current;
      const cat = catElement();
      if (!node) return;
      // The winter tokens are scoped to the workspace layout; the bubble is portaled outside
      // it (like the cat), so it takes the layout's current token values.
      if (!node.dataset.themed) {
        const theme = document.querySelector('[data-workspace-theme]');
        if (theme) {
          const values = getComputedStyle(theme);
          THEME_TOKENS.forEach((name) => { const value = values.getPropertyValue(name).trim(); if (value) node.style.setProperty(name, value); });
        }
        node.dataset.themed = 'true';
      }
      const parent = node.parentElement;
      const inDialog = parent && parent !== document.body;
      const docked = node.dataset.journey === 'true' && (inDialog || !catAvailable());
      // Journey bubbles follow the user into dialogs (see journeyHost); other bubbles step aside.
      if ((node.dataset.journey !== 'true' && modalOpen()) || (!docked && !catAvailable())) { node.style.visibility = 'hidden'; return; }
      node.style.visibility = 'visible';
      // Hold still while the pointer or keyboard is on the bubble, so its buttons are easy to use.
      if (node.matches(':hover, :focus-within')) return;
      if (docked) {
        const target = document.querySelector('.mochi-guide-target')?.getBoundingClientRect();
        const bw = node.offsetWidth, bh = node.offsetHeight;
        let y = window.innerHeight - bh - 16;
        if (target && target.bottom > y && target.top < y + bh) y = 78; // never cover the highlighted control
        // A transformed dialog becomes the containing block for fixed elements.
        const box = inDialog && getComputedStyle(parent).transform !== 'none' ? parent.getBoundingClientRect() : { left: 0, top: 0 };
        node.style.transform = `translate3d(${Math.round(window.innerWidth - bw - 16 - box.left)}px, ${Math.round(y - box.top)}px, 0)`;
        node.dataset.side = 'true';
        return;
      }
      const r = cat.getBoundingClientRect();
      const bw = node.offsetWidth, bh = node.offsetHeight, vw = window.innerWidth;
      const minX = Math.max(8, (document.querySelector('.guc-shell-sidebar')?.getBoundingClientRect().right ?? 0) + 8);
      const centre = r.left + r.width / 2;
      const catTop = r.top + r.height * 0.14;
      let x = Math.min(Math.max(minX, centre - bw / 2), vw - bw - 8);
      let y = catTop - bh - 10;
      let side = false;
      if (y < 78) { // not enough room above (cat on a high ledge): sit beside the cat instead
        side = true;
        y = Math.max(78, r.top + r.height * 0.2);
        x = centre + r.width * 0.35 + bw + 8 <= vw ? centre + r.width * 0.35 : Math.max(minX, centre - r.width * 0.35 - bw);
      }
      node.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
      node.dataset.side = String(side);
      node.style.setProperty('--mochi-tail-x', `${Math.min(Math.max(18, centre - x), bw - 18)}px`);
    };
    place();
    return () => cancelAnimationFrame(raf);
  }, [shownKey]);

  useEffect(() => () => { clearTimeout(hideTimer.current); clearTimeout(state.current.highlight); }, []);

  const showWay = () => {
    const guide = bubble?.guide;
    const target = guide && document.querySelector(guide.selector);
    if (!target || !visible(target)) { hide(); return; }
    target.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
    document.querySelectorAll('.mochi-guide-target').forEach((node) => node.classList.remove('mochi-guide-target'));
    target.classList.add('mochi-guide-target');
    clearTimeout(state.current.highlight);
    state.current.highlight = setTimeout(() => target.classList.remove('mochi-guide-target'), 3_500);
    say(guide.text, { kind: 'guide', solicited: true });
  };

  if (!user || typeof document === 'undefined') return null;

  // An active journey owns the bubble until it ends or the user stops it.
  if (journey.active) {
    const { view, progress } = journey;
    const act = (id) => (id === 'go' ? journey.goThere() : journey.advance());
    return createPortal(
      <div ref={nodeRef} className="mochi-bubble" data-journey="true" role="status" aria-live="polite" style={{ visibility: 'hidden' }}
        onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); journey.cancel(); } }}>
        <p className="mochi-bubble__eyebrow">{progress.label} · {progress.index} of {progress.total}</p>
        <p className="mochi-bubble__text">{view?.text ?? JOURNEY_COPY.waiting}</p>
        <div className="mochi-bubble__actions">
          {view?.actions.map((action) => (
            <button key={action.id} type="button" className="mochi-bubble__action" onClick={() => act(action.id)}>
              {action.label === 'finish' ? LABELS.finishGuide : action.label}
            </button>
          ))}
          <button type="button" className="mochi-bubble__link" onClick={journey.cancel}>{LABELS.declineGuide}</button>
        </div>
        <button type="button" className="mochi-bubble__close" onClick={journey.cancel} aria-label="Stop the guided journey">
          <X size={14} aria-hidden="true" />
        </button>
      </div>,
      journeyHost,
    );
  }

  // A bubble belongs to the page it was spoken on; navigating away retires it.
  if (!bubble || bubble.path !== pathname) return null;
  const offerJourneys = journey.journeys.length > 0 && !isSensitiveRoute(pathname);
  return createPortal(
    <div ref={nodeRef} className="mochi-bubble" role="status" aria-live="polite" style={{ visibility: 'hidden' }}
      onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); dismiss(); } }}>
      <p className="mochi-bubble__text">{bubble.text}</p>
      <div className="mochi-bubble__actions">
        {bubble.kind === 'menu' ? <>
          {journey.journeys.map((item) => (
            <button key={item.id} type="button" className="mochi-bubble__action" onClick={() => startJourney(item.id)}>{item.label}</button>
          ))}
          {bubble.guide && <button type="button" className="mochi-bubble__link" onClick={showWay}>Just this page</button>}
          <button type="button" className="mochi-bubble__link" onClick={() => hide()}>{LABELS.declineGuide}</button>
        </> : (bubble.guide || (bubble.kind === 'pet' && offerJourneys)) && (
          <button type="button" className="mochi-bubble__action" onClick={offerJourneys ? openJourneyMenu : showWay}>{LABELS.acceptGuide}</button>
        )}
        {(['pet', 'annoyed'].includes(bubble.kind) || muted) && (
          <button type="button" className="mochi-bubble__link" onClick={() => setMochiMuted(!muted)} aria-pressed={muted}>
            {muted ? LABELS.unmute : LABELS.mute}
          </button>
        )}
      </div>
      <button type="button" className="mochi-bubble__close" onClick={dismiss} aria-label={LABELS.dismiss}>
        <X size={14} aria-hidden="true" />
      </button>
    </div>,
    document.body,
  );
}

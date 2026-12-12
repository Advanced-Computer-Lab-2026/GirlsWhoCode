import { flushSync } from 'react-dom';

// Opening a book: the selected volume on the shelf grows into the reading page
// (and shrinks back on return) with a shared-element view transition. The book
// and the page both carry view-transition-name "lib-volume" (library.css).
// Browsers without view transitions, or with reduced motion, switch instantly.
export function volumeTransition(update) {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || reduce) { update(); return; }
    document.startViewTransition(() => flushSync(update));
}

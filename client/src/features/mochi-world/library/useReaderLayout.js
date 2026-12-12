import { useLayoutEffect } from 'react';

// Space taken below an element by its ancestors' bottom padding/borders and by
// any following siblings, so a pane can end exactly at the viewport's bottom.
function spaceBelow(node) {
    let below = 0;
    for (let el = node; el && el !== document.body; el = el.parentElement) {
        const parent = el.parentElement;
        if (!parent) break;
        const style = getComputedStyle(parent);
        below += parseFloat(getComputedStyle(el).marginBottom) || 0;
        for (let next = el.nextElementSibling; next; next = next.nextElementSibling) {
            const ns = getComputedStyle(next);
            if (ns.position === 'absolute' || ns.position === 'fixed' || ns.display === 'none') continue;
            below += next.getBoundingClientRect().height + (parseFloat(style.rowGap) || 0);
        }
        below += (parseFloat(style.paddingBottom) || 0) + (parseFloat(style.borderBottomWidth) || 0);
    }
    return below;
}

// What the portal keeps fixed or sticky along the top edge: a full-width
// header pushes pinned bars down; a small floating control (the phone menu
// button) only needs room beside them.
function topObstacles() {
    let top = 0;
    let left = 0;
    for (const x of [16, window.innerWidth / 2, window.innerWidth - 16]) {
        for (const el of document.elementsFromPoint(x, 24)) {
            if (el.closest('.lib-reader')) continue;
            for (let node = el; node && node !== document.body; node = node.parentElement) {
                if (!/fixed|sticky/.test(getComputedStyle(node).position)) continue;
                const rect = node.getBoundingClientRect();
                if (rect.top <= 24 && rect.height < window.innerHeight / 3) {
                    if (rect.width > window.innerWidth / 2) top = Math.max(top, rect.bottom);
                    else if (rect.left < window.innerWidth / 2) left = Math.max(left, rect.right);
                }
                break;
            }
        }
    }
    return { top, left };
}

// Sets --lib-fit-h (the height that ends at the viewport's bottom edge) and
// --lib-sticky-top (where sticky bars stop on phones) on the given element.
export function useFitToViewport(ref) {
    useLayoutEffect(() => {
        const node = ref.current;
        if (!node) return undefined;
        let frame = 0;
        const update = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                const top = node.getBoundingClientRect().top + window.scrollY;
                node.style.setProperty('--lib-env-top', `${Math.max(0, top)}px`);
                node.style.setProperty('--lib-fit-h', `${Math.max(320, Math.floor(window.innerHeight - top - spaceBelow(node)))}px`);
                const { top: pinTop, left: pinLeft } = topObstacles();
                node.style.setProperty('--lib-sticky-top', `${pinTop}px`);
                node.style.setProperty('--lib-sticky-left', `${pinLeft ? pinLeft - node.getBoundingClientRect().left + 6 : 0}px`);
            });
        };
        update();
        window.addEventListener('resize', update);
        const observer = new ResizeObserver(update);
        observer.observe(document.body);
        return () => { cancelAnimationFrame(frame); window.removeEventListener('resize', update); observer.disconnect(); };
    }, [ref]);
}

import { useEffect, useState } from 'react';

// Fits a cols×rows tile world into its container. Returns the on-screen tile
// size (CSS px) and the independent high-DPI backing canvas tile size.
export function useTileFit(wrapRef, cols, rows, { min = 16, max = 72, heightFraction = null, bottomReserve = null } = {}) {
    const [cssTile, setCssTile] = useState(min);
    useEffect(() => {
        const element = wrapRef.current;
        if (!element || !cols || !rows) return undefined;
        // Growing the world can add a page scrollbar, which narrows the
        // container, which shrinks the world, which removes the scrollbar…
        // That loop made the canvas flicker between two sizes. Only grow when
        // the larger size still fits with a scrollbar's width to spare.
        const GROW_SLACK = 24;
        const size = (width) => {
            const byWidth = width / cols;
            const byHeight = heightFraction ? (window.innerHeight * heightFraction) / rows : Infinity;
            const viewportBudget = bottomReserve == null ? Infinity : Math.max(rows * min, window.innerHeight - Math.max(0, element.getBoundingClientRect().top) - bottomReserve) / rows;
            return Math.max(min, Math.min(max, Math.floor(Math.min(byWidth, byHeight, viewportBudget))));
        };
        const fit = () => {
            const width = element.clientWidth;
            if (width <= 0) return;
            // A narrow mobile viewport can scroll the cafe map, but never the page.
            setCssTile((previous) => {
                const next = size(width);
                if (next <= previous) return next;
                return Math.max(previous, size(width - GROW_SLACK));
            });
        };
        fit();
        const observer = new ResizeObserver(fit);
        observer.observe(element);
        window.addEventListener('resize', fit);
        return () => { observer.disconnect(); window.removeEventListener('resize', fit); };
    }, [wrapRef, cols, rows, min, max, heightFraction, bottomReserve]);
    const ratio = typeof window === 'undefined' ? 1 : Math.min(2, window.devicePixelRatio || 1);
    const renderTile = Math.max(32, Math.ceil(cssTile * ratio));
    return { cssTile, renderTile };
}

import { useEffect, useRef } from "react";

export function initialViewportPageSize() {
  if (typeof window === 'undefined') return 7;
  const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
  const available = viewportHeight - Math.min(260, viewportHeight * 0.28) - 44 - 64 - 24;
  return Math.max(3, Math.min(30, Math.floor(available / 68)));
}

/** Fit directory rows to the viewport while keeping the pagination visible. */
export default function useViewportPageSize({ resultsRef, enabled, pageSize, setPageSize, setPage }) {
  const lastMeasuredRowHeight = useRef(68);

  useEffect(() => {
    if (!enabled || !resultsRef.current) return;

    const results = resultsRef.current;
    let frame = 0;
    const measure = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        if (!results.isConnected) return;
        const table = results.querySelector("table");
        const header = table?.querySelector("thead");
        const row = table?.querySelector("tbody tr");
        if (!table || !header || !row) return;

        // A real row is more reliable than assuming every table has the same density.
        // Remember its height in case the current page contains fewer rows.
        if (row.querySelector("td")) {
          lastMeasuredRowHeight.current = Math.max(58, row.getBoundingClientRect().height);
        }
        const footer = results.querySelector(".guc-advisor-pagination");
        const reservedFooterHeight = Math.max(64, footer?.getBoundingClientRect().height ?? 0);
        // A stable viewport budget: scrolling must never alter the page size.
        // Reserve room above the table for the workspace controls without
        // using its scroll-dependent viewport position.
        const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
        const reservedTopHeight = Math.min(260, viewportHeight * 0.28);
        const available = viewportHeight - reservedTopHeight
          - header.getBoundingClientRect().height - reservedFooterHeight - 24;
        const nextSize = Math.max(3, Math.min(30, Math.floor(available / lastMeasuredRowHeight.current)));
        if (nextSize !== pageSize) {
          setPage(1);
          setPageSize(nextSize);
        }
      });
    };

    measure();
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, [enabled, pageSize, resultsRef, setPage, setPageSize]);
}

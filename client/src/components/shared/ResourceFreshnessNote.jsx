import { createPortal } from 'react-dom';
import { CircleAlert, RefreshCw } from 'lucide-react';
import './resource-freshness-note.css';

function savedTime(savedAt) {
    return savedAt ? new Date(savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null;
}

/**
 * Status for a page showing saved (cached) data. Portaled and fixed-position, so it
 * never changes the page's structure or layout.
 * - 'refreshing': nothing visible; screen readers hear "Updating".
 * - 'stale': a quiet "Updating saved data" note.
 * - 'refresh-failed': the saved time and a Retry action.
 */
export function ResourceFreshnessNote({ freshness, savedAt, onRetry }) {
    let note = null;
    if (freshness === 'refreshing') {
        note = <span className="sr-only" role="status">Updating</span>;
    } else if (freshness === 'stale') {
        note = <p className="guc-freshness-note" role="status" data-state="stale">
            <RefreshCw size={14} aria-hidden="true" className="guc-freshness-note__spin" />
            Updating saved data…
        </p>;
    } else if (freshness === 'refresh-failed') {
        const time = savedTime(savedAt);
        note = <div className="guc-freshness-note" role="alert" data-state="failed">
            <CircleAlert size={14} aria-hidden="true" />
            <span>Couldn’t refresh.{time ? ` Showing data from ${time}.` : ' Showing saved data.'}</span>
            {onRetry && <button type="button" onClick={onRetry}>Retry</button>}
        </div>;
    }
    return note && typeof document !== 'undefined' ? createPortal(note, document.body) : null;
}

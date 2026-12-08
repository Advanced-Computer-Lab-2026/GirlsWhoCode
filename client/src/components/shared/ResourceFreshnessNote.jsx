import { createPortal } from 'react-dom';
import { CircleAlert } from 'lucide-react';
import './resource-freshness-note.css';

function savedTime(savedAt) {
    return savedAt ? new Date(savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null;
}

/**
 * Status for a page showing saved (cached) data. Portaled and fixed-position, so it
 * never changes the page's structure or layout.
 * - 'refreshing' / 'stale': nothing visible (a successful background refresh needs no
 *   indicator); screen readers hear "Updating".
 * - 'refresh-failed': the saved time and a Retry action.
 */
export function ResourceFreshnessNote({ freshness, savedAt, onRetry, inline = false }) {
    let note = null;
    if (freshness === 'refreshing' || freshness === 'stale') {
        note = <span className="sr-only" role="status">Updating</span>;
    } else if (freshness === 'refresh-failed') {
        const time = savedTime(savedAt);
        note = <div className="guc-freshness-note" role="alert" data-state="failed">
            <CircleAlert size={14} aria-hidden="true" />
            <span>Couldn’t refresh.{time ? ` Showing data from ${time}.` : ' Showing saved data.'}</span>
            {onRetry && <button type="button" onClick={onRetry}>Retry</button>}
        </div>;
    }
    if (inline) return note;
    return note && typeof document !== 'undefined' ? createPortal(note, document.body) : null;
}

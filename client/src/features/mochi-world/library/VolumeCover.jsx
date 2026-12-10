import { BookOpen } from 'lucide-react';

// Shared course identity for the library and the focus desk. No generated titles.
export function volumeTone(code = '') {
    const known = { MATH501: 0, CSEN701: 2, CSEN501: 4, CSEN605: 1, DMET502: 5, RSCH701: 3 };
    return known[code] ?? (Array.from(String(code)).reduce((sum, char) => sum + char.charCodeAt(0), 0) % 6);
}
export default function VolumeCover({ item, compact = false }) {
    const code = item.course?.code ?? item.courseCode ?? 'General study';
    return <span className="mochi-volume-cover" data-tone={volumeTone(code)} data-compact={compact} aria-hidden="true">
        <span className="mochi-volume-code">{code}</span><BookOpen />
        {!compact && <strong>{item.title}</strong>}
        <span className="mochi-volume-ornament">✦</span>
    </span>;
}

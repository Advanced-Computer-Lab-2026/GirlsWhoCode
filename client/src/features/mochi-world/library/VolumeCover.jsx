import { BookOpen } from 'lucide-react';
import { volumeTone } from './libraryUtils.js';

// Course volume art for the library and the focus desk. No generated titles.

export default function VolumeCover({ item, compact = false }) {
    const code = item.course?.code ?? item.courseCode ?? 'General study';
    return <span className="mochi-volume-cover" data-tone={volumeTone(code)} data-compact={compact} aria-hidden="true">
        <span className="mochi-volume-code">{code}</span><BookOpen />
        {!compact && <strong>{item.title}</strong>}
        <span className="mochi-volume-ornament">✦</span>
    </span>;
}

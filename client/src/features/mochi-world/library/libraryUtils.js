// Small shared helpers for the Learning library.
export const courseOf = item => item.course?.code ?? item.courseCode ?? 'General study';
export const SHELF_SIZE = 6;
export const LIBRARY_ART = '/mochi-world/illustrated/painted-library.webp';

// A cover title: the topic before any colon or comma, without "My notes:",
// limited to whole words (never cut mid-word).
export function coverTitle(item, maxChars = 30) {
    const words = String(item.title ?? '').replace(/^my notes:\s*/i, '').replace(/[:,(].*$/, '').trim().split(/\s+/).filter(Boolean);
    let out = '';
    for (const word of words) {
        const next = out ? `${out} ${word}` : word;
        if (next.length > maxChars) break;
        out = next;
    }
    // Never end a cover on a joining word ("SQL aggregation and").
    out = out.replace(/(\s+(and|or|of|the|a|an|to|in|for|with|&))+$/i, '');
    return out || words[0] || 'Untitled';
}

// Shrinks a cover's type when its longest word is long, so words never break.
// Type scale for a cover title: about `perLine` characters fit a line at full
// size and the cover shows three lines. Words longer than a line hyphenate
// (the cover sets hyphens: auto), so they only shrink the type down to `floor`.
export function coverFit(title, perLine = 10, floor = .74) {
    const words = title.split(/[\s-]+/).filter(Boolean);
    const longest = Math.max(...words.map(word => word.length), 1);
    const byWord = perLine / Math.min(longest, perLine * 1.3);
    const byLength = (perLine * 3) / (title.length * 1.15); // 15% lost to word wrapping
    return Math.max(floor, Math.min(1, byWord, byLength)).toFixed(3);
}

// Which emblem a cover shows, from the title first and then the course family.
const EMBLEMS = [
    [/\b(sql|database|data ?base|normal|query|relational)/i, 'database'],
    [/\b(circuit|flip|logic|digital|verilog|fsm|state machine)/i, 'circuit'],
    [/\b(memory|cache|register|mapped|gpio|i\/o|embedded|interrupt)/i, 'layers'],
    [/\b(induction|proof|recurrence|counting|graph theory|math|algebra|calculus|probab)/i, 'sigma'],
    [/\b(view|camera|graphic|render|animation|keyframe|projection|audio|video|media)/i, 'eye'],
    [/\b(research|proposal|literature|writing|essay)/i, 'network'],
    [/\b(algorithm|sorting|dynamic programming|tcp|network|scheduling)/i, 'braces'],
];
const FAMILIES = { MATH: 'sigma', CSEN: 'braces', DMET: 'eye', RSCH: 'network', COMM: 'network', ELCT: 'circuit' };
export function emblemFor(item) {
    const title = String(item.title ?? '');
    const found = EMBLEMS.find(([pattern]) => pattern.test(title));
    if (found) return found[1];
    return FAMILIES[courseOf(item).slice(0, 4).toUpperCase()] ?? 'book';
}

// Splits saved notes (plain text or common Markdown) into blocks the reader
// renders as React elements; nothing is ever injected as HTML.
const LIST = /^\s*(?:([-+*])|(\d+)[.)])\s+(.+)$/;
const RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const STARTS_BLOCK = /^\s*(?:#{1,6}\s|```|~~~|[-+*]\s|\d+[.)]\s|>|\$\$|\\\[)/;

// Turns flat list rows into nested lists: a row indented further than the
// previous item becomes the start of that item's sub-list.
function buildList(rows) {
    const root = { type: 'list', ordered: rows[0].ordered, start: rows[0].start, items: [], indent: rows[0].indent };
    const stack = [root];
    for (const row of rows) {
        while (stack.length > 1 && row.indent < stack[stack.length - 1].indent) stack.pop();
        let list = stack[stack.length - 1];
        const parent = list.items[list.items.length - 1];
        if (row.indent > list.indent && parent) {
            parent.children = { type: 'list', ordered: row.ordered, start: row.start, items: [], indent: row.indent };
            stack.push(parent.children);
            list = parent.children;
        }
        list.items.push({ text: row.text, checked: row.checked, children: null });
    }
    return root;
}

const cells = line => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim());

export function parseNoteBlocks(text) {
    const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
    const blocks = [];
    for (let i = 0; i < lines.length;) {
        const line = lines[i++];
        if (!line.trim()) continue;
        const fence = line.match(/^\s*(```|~~~)\s*([\w+-]*)/);
        if (fence) {
            const code = [];
            while (i < lines.length && !lines[i].trim().startsWith(fence[1])) code.push(lines[i++]);
            if (i < lines.length) i++;
            blocks.push({ type: 'code', lang: fence[2] || null, text: code.join('\n') });
            continue;
        }
        // Display equations: $$ … $$ or \[ … \], on one line or several.
        const math = line.match(/^\s*(\$\$|\\\[)(.*)$/);
        if (math) {
            const close = math[1] === '$$' ? '$$' : '\\]';
            let body = math[2];
            if (body.trimEnd().endsWith(close)) body = body.trimEnd().slice(0, -close.length);
            else {
                const rest = [body];
                while (i < lines.length && !lines[i].trimEnd().endsWith(close)) rest.push(lines[i++]);
                if (i < lines.length) rest.push(lines[i++].trimEnd().slice(0, -close.length));
                body = rest.join('\n');
            }
            blocks.push({ type: 'math', text: body.trim() });
            continue;
        }
        const heading = line.match(/^\s*(#{1,6})\s+(.+)$/);
        if (heading) { blocks.push({ type: 'heading', level: heading[1].length, text: heading[2] }); continue; }
        if (line.includes('|') && i < lines.length && RULE.test(lines[i])) {
            const head = cells(line);
            i++;
            const rows = [];
            while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(cells(lines[i++]));
            blocks.push({ type: 'table', head, rows });
            continue;
        }
        if (/^\s*>/.test(line)) {
            const quote = [line.replace(/^\s*>\s?/, '')];
            while (i < lines.length && /^\s*>/.test(lines[i])) quote.push(lines[i++].replace(/^\s*>\s?/, ''));
            blocks.push({ type: 'quote', text: quote.join('\n') });
            continue;
        }
        if (LIST.test(line)) {
            // Consecutive list lines (any indentation) and their indented
            // continuation lines form one list; indentation decides nesting.
            const rows = [];
            for (let current = line; ;) {
                const m = current.match(LIST);
                if (m) {
                    const task = m[3].match(/^\[([ xX])\]\s+(.*)$/);
                    rows.push({ indent: current.match(/^\s*/)[0].replace(/\t/g, '    ').length, ordered: Boolean(m[2]), start: m[2] ? Number(m[2]) : undefined,
                        text: task ? task[2] : m[3], checked: task ? task[1] !== ' ' : undefined });
                } else rows[rows.length - 1].text += `\n${current.trim()}`;
                const next = lines[i];
                if (next === undefined || !next.trim()) break;
                if (!LIST.test(next) && !(/^\s{2,}\S/.test(next) && !STARTS_BLOCK.test(next.trimStart()))) break;
                const nextItem = next.match(LIST);
                if (nextItem && next.match(/^\s*/)[0].length <= rows[0].indent && Boolean(nextItem[2]) !== rows[0].ordered) break;
                current = lines[i++];
            }
            blocks.push(buildList(rows));
            continue;
        }
        const paragraph = [line];
        while (i < lines.length && lines[i].trim() && !STARTS_BLOCK.test(lines[i]) && !(lines[i].includes('|') && RULE.test(lines[i + 1] ?? ''))) paragraph.push(lines[i++]);
        blocks.push({ type: 'paragraph', text: paragraph.join('\n') });
    }
    return blocks;
}

// Inline spans: `code`, **bold**, *italic*, $math$ and \( math \).
export const INLINE = /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|\$(?=\S)[^$\n]*?\S\$(?!\d)|\\\([^\n]+?\\\)|(?<![\w*])\*(?=\S)[^*\n]*?\S\*(?![\w*]))/g;

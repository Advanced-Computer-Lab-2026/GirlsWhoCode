// Render the common text/Markdown blocks as React text, never injected HTML.
function inline(text) {
    return text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__)/g).map((part, index) => {
        if (part.startsWith('`') && part.endsWith('`') && part.length > 2) return <code key={index}>{part.slice(1,-1)}</code>;
        if ((part.startsWith('**') && part.endsWith('**')) || (part.startsWith('__') && part.endsWith('__'))) return <strong key={index}>{part.slice(2,-2)}</strong>;
        return part;
    });
}
export function parseNoteBlocks(text) {
    const lines = String(text ?? '').replace(/\r\n?/g,'\n').split('\n');
    const blocks=[];
    for (let i=0;i<lines.length;) {
        const line=lines[i++];
        if (!line.trim()) continue;
        if (/^\s*```/.test(line)) {
            const code=[];
            while(i<lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i++]);
            if(i<lines.length)i++;
            blocks.push({type:'code',text:code.join('\n')});continue;
        }
        const heading=line.match(/^\s*(#{1,6})\s+(.+)$/);
        if(heading){blocks.push({type:'heading',level:heading[1].length,text:heading[2]});continue;}
        const match=line.match(/^\s*(?:([-+*])|(\d+)\.)\s+(.+)$/);
        if(match){
            const ordered=Boolean(match[2]);const items=[match[3]];
            while(i<lines.length){const m=lines[i].match(/^\s*(?:([-+*])|(\d+)\.)\s+(.+)$/);if(!m||Boolean(m[2])!==ordered)break;items.push(m[3]);i++;}
            blocks.push({type:ordered?'ol':'ul',items,start:ordered?Number(match[2]):undefined});continue;
        }
        const paragraph=[line];
        while(i<lines.length && lines[i].trim() && !/^\s*(?:#{1,6}\s|```|[-+*]\s|\d+\.\s)/.test(lines[i]))paragraph.push(lines[i++]);
        blocks.push({type:'paragraph',text:paragraph.join('\n')});
    }
    return blocks;
}
export default function SourceNotes({text}) {
    return <article className="mochi-note-prose">{parseNoteBlocks(text).map((block,index)=>{
        if(block.type==='code')return <pre key={index}><code>{block.text}</code></pre>;
        if(block.type==='heading'){const Tag=block.level<=2?'h3':'h4';return <Tag key={index}>{inline(block.text)}</Tag>;}
        if(block.type==='ul'||block.type==='ol'){const Tag=block.type;return <Tag key={index} start={block.start}>{block.items.map((item,i)=><li key={i}>{inline(item)}</li>)}</Tag>;}
        return <p key={index}>{inline(block.text)}</p>;
    })}</article>;
}

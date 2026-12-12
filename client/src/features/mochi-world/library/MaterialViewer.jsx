import { useState } from 'react';
import { ChevronLeft, ChevronRight, FileText, Layers, ListChecks, RefreshCw, Sparkles } from 'lucide-react';
import { Button } from '../../../components/ui/button.jsx';

const SECTIONS = [['SUMMARY', 'Summary', 'summary', FileText], ['FLASHCARDS', 'Flashcards', 'flashcards', Layers], ['QUESTIONS', 'Practice questions', 'questions', ListChecks]];

function Quote({ text }) {
    return <details className="mochi-reading-evidence"><summary>Source excerpt</summary><p className="mochi-quote">From the notes: &ldquo;{text}&rdquo;</p></details>;
}

function Summary({ output }) {
    return (
        <div className="space-y-3">
            {output.overview && <p className="mochi-lede">{output.overview}</p>}
            <p className="mochi-section__title">Key points</p>
            <ul className="mochi-points">
                {(output.keyPoints ?? []).map((item, index) => (
                    <li key={index}>
                        <p className="text-sm">{item.point}</p>
                        <Quote text={item.sourceQuote} />
                    </li>
                ))}
            </ul>
        </div>
    );
}

function Flashcards({ output }) {
    const [index, setIndex] = useState(0);
    const [flipped, setFlipped] = useState(false);
    const cards = output.cards ?? [];
    const card = cards[Math.min(index, cards.length - 1)];
    const go = delta => { setIndex(i => (i + delta + cards.length) % cards.length); setFlipped(false); };
    if (!card) return <p className="mochi-muted">No supported flashcards were generated.</p>;
    return (
        <div className="space-y-3">
            <p className="text-sm text-muted-foreground" aria-live="polite">Card {Math.min(index, cards.length - 1) + 1} of {cards.length}</p>
            <div className="mochi-flashcard" data-side={flipped ? 'back' : 'front'}>
                <p className="mochi-flashcard__side">{flipped ? 'Answer' : 'Question'}</p>
                <p className="mochi-flashcard__text">{flipped ? card.back : card.front}</p>
                {flipped && <div className="mt-2"><Quote text={card.sourceQuote} /></div>}
            </div>
            <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => go(-1)} disabled={cards.length < 2}><ChevronLeft /> Previous</Button>
                <Button size="sm" onClick={() => setFlipped(f => !f)}>{flipped ? 'Show question' : 'Show answer'}</Button>
                <Button size="sm" variant="outline" onClick={() => go(1)} disabled={cards.length < 2}>Next <ChevronRight /></Button>
            </div>
        </div>
    );
}

function Questions({ output }) {
    const [revealed, setRevealed] = useState(() => new Set());
    const toggle = index => setRevealed(current => {
        const next = new Set(current);
        if (next.has(index)) next.delete(index); else next.add(index);
        return next;
    });
    return (
        <ol className="space-y-3">
            {output.questions.map((q, index) => (
                <li key={index} className="mochi-question">
                    <p className="text-sm font-medium">{index + 1}. {q.question}</p>
                    {q.options && <ul className="list-inside list-[upper-alpha] text-sm">{q.options.map((o, i) => <li key={i}>{o}</li>)}</ul>}
                    <Button size="sm" variant="outline" aria-expanded={revealed.has(index)} onClick={() => toggle(index)}>
                        {revealed.has(index) ? 'Hide answer' : 'Show answer'}
                    </Button>
                    {revealed.has(index) && (
                        <div className="mochi-answer">
                            <p className="text-sm"><span className="font-semibold">Answer:</span> {q.answer}</p>
                            <p className="text-sm">{q.explanation}</p>
                            <Quote text={q.sourceQuote} />
                        </div>
                    )}
                </li>
            ))}
        </ol>
    );
}

// Shows a material's generated study aids. Generation is optional: when AI
// is unavailable the material and anything already generated still work.
// `section` and `hideTabs` let a parent (the library reader) own the tabs.
export default function MaterialViewer({ material, onGenerate, generating, failure = null, sourceLabel = 'your material', section: controlled, hideTabs = false }) {
    const [own, setSection] = useState('SUMMARY');
    const section = controlled ?? own;
    const [, label, field] = SECTIONS.find(([kind]) => kind === section);
    const output = material.outputs?.[field];
    return (
        <div className="grid gap-3">
            {!hideTabs && (
                <div className="mochi-segmented" role="tablist" aria-label="Study aids">
                    {SECTIONS.map(([kind, text, , Icon]) => (
                        <button key={kind} type="button" role="tab" className="mochi-segment" aria-selected={section === kind} onClick={() => setSection(kind)}>
                            <Icon aria-hidden="true" />{text}
                        </button>
                    ))}
                </div>
            )}
            {output ? (
                <>
                    {section === 'SUMMARY' && <Summary output={output} />}
                    {section === 'FLASHCARDS' && <Flashcards key={output.generatedAt} output={output} />}
                    {section === 'QUESTIONS' && <Questions key={output.generatedAt} output={output} />}
                    <p className="mochi-muted text-xs">
                        Generated by AI from {sourceLabel} only{output.discarded ? `; ${output.discarded} item(s) not supported by ${sourceLabel} were removed` : ''}.
                        It may still contain mistakes, so check it against your course resources.
                    </p>
                </>
            ) : (
                <p className="mochi-muted">{onGenerate ? `Create ${label.toLowerCase()} from this material when you are ready.` : `No ${label.toLowerCase()} yet.`}</p>
            )}
            {failure?.kind === section && (
                <div className="mochi-notice" role="alert">
                    <p className="font-medium">{failure.message}</p>
                    <p className="mochi-muted">{failure.explanation}</p>
                </div>
            )}
            {onGenerate && (
                <Button size="sm" className="justify-self-start" variant={output ? 'outline' : 'default'} disabled={Boolean(generating)} onClick={() => onGenerate(section)}>
                    {output ? <RefreshCw /> : <Sparkles />}{generating === section ? 'Generating…' : output ? `Regenerate ${label.toLowerCase()}` : `Generate ${label.toLowerCase()}`}
                </Button>
            )}
        </div>
    );
}

// A small TeX renderer for the maths that appears in study notes: fractions,
// roots, sub/superscripts, Greek letters, operators and text. It builds React
// elements (never HTML strings) and shows anything it does not know verbatim,
// so the saved notes are never altered or hidden.

const SYMBOLS = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ',
    lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
    Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
    le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', equiv: '≡', sim: '∼', propto: '∝', ll: '≪', gg: '≫',
    to: '→', rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔', iff: '⇔', implies: '⇒', mapsto: '↦',
    cdot: '·', times: '×', div: '÷', pm: '±', mp: '∓', ast: '∗', star: '⋆', circ: '∘', bullet: '•', oplus: '⊕', otimes: '⊗',
    infty: '∞', partial: '∂', nabla: '∇', sum: '∑', prod: '∏', int: '∫', oint: '∮',
    in: '∈', notin: '∉', ni: '∋', subset: '⊂', subseteq: '⊆', supset: '⊃', supseteq: '⊇', cup: '∪', cap: '∩', setminus: '∖', emptyset: '∅', varnothing: '∅',
    forall: '∀', exists: '∃', neg: '¬', lnot: '¬', land: '∧', wedge: '∧', lor: '∨', vee: '∨', top: '⊤', bot: '⊥', mid: '∣', parallel: '∥',
    ldots: '…', cdots: '⋯', dots: '…', vdots: '⋮', prime: '′', degree: '°',
    lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉', langle: '⟨', rangle: '⟩', vert: '|', lvert: '|', rvert: '|', '|': '‖',
    '{': '{', '}': '}', '%': '%', '$': '$', '&': '&', '#': '#', _: '_',
};
const SPACES = { ',': ' ', ':': ' ', ';': ' ', ' ': ' ', quad: ' ', qquad: '  ', '!': '' };
const FUNCTIONS = new Set(['log', 'ln', 'lg', 'exp', 'sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'max', 'min', 'lim', 'sup', 'inf', 'det', 'gcd', 'mod', 'bmod', 'Pr', 'arg', 'deg', 'dim', 'ker']);
const UPRIGHT = new Set(['text', 'mathrm', 'textrm', 'operatorname', 'mathsf', 'textsf']);
const IGNORED = new Set(['left', 'right', 'big', 'Big', 'bigg', 'Bigg', 'displaystyle', 'limits', 'nolimits']);

function parse(source) {
    let i = 0;
    const group = closing => {
        const nodes = [];
        while (i < source.length) {
            const ch = source[i];
            if (ch === closing) { i++; return nodes; }
            if (ch === '{') { i++; nodes.push({ type: 'group', body: group('}') }); continue; }
            if (ch === '^' || ch === '_') {
                i++;
                const target = nodes.pop() ?? { type: 'text', text: '' };
                const arg = atom();
                const scripted = target.type === 'scripts' ? target : { type: 'scripts', base: target };
                scripted[ch === '^' ? 'sup' : 'sub'] = arg;
                nodes.push(scripted);
                continue;
            }
            if (ch === '\\') { nodes.push(command()); continue; }
            i++;
            if (/\s/.test(ch)) continue;
            nodes.push(/[A-Za-z]/.test(ch) ? { type: 'var', text: ch } : /[0-9.]/.test(ch) ? { type: 'num', text: ch } : { type: 'op', text: ch });
        }
        return nodes;
    };
    const atom = () => {
        while (source[i] === ' ') i++;
        if (source[i] === '{') { i++; return { type: 'group', body: group('}') }; }
        if (source[i] === '\\') return command();
        const ch = source[i++] ?? '';
        return /[A-Za-z]/.test(ch) ? { type: 'var', text: ch } : { type: 'num', text: ch };
    };
    const argument = () => {
        while (source[i] === ' ') i++;
        if (source[i] !== '{') return atom();
        i++;
        return { type: 'group', body: group('}') };
    };
    const rawArgument = () => {
        while (source[i] === ' ') i++;
        if (source[i] !== '{') return '';
        let depth = 0;
        const start = ++i;
        for (; i < source.length; i++) {
            if (source[i] === '{') depth++;
            else if (source[i] === '}') { if (depth === 0) break; depth--; }
        }
        return source.slice(start, i++);
    };
    const command = () => {
        i++;
        let name = source[i] ?? '';
        if (/[A-Za-z]/.test(name)) { const m = source.slice(i).match(/^[A-Za-z]+/); name = m[0]; }
        i += name.length;
        if (name in SPACES) return { type: 'text', text: SPACES[name] };
        if (IGNORED.has(name)) return { type: 'text', text: '' };
        if (name === 'frac' || name === 'dfrac' || name === 'tfrac') return { type: 'frac', num: argument(), den: argument() };
        if (name === 'sqrt') {
            let index = null;
            if (source[i] === '[') { const end = source.indexOf(']', i); index = source.slice(i + 1, end); i = end + 1; }
            return { type: 'sqrt', index, body: argument() };
        }
        if (UPRIGHT.has(name)) return { type: 'upright', text: rawArgument() };
        if (name === 'mathbf' || name === 'textbf' || name === 'boldsymbol') return { type: 'bold', body: argument() };
        if (name === 'overline' || name === 'bar') return { type: 'overline', body: argument() };
        if (name === 'hat') return { type: 'accent', mark: '̂', body: argument() };
        if (name === 'vec') return { type: 'accent', mark: '⃗', body: argument() };
        if (FUNCTIONS.has(name)) return { type: 'fn', text: name === 'bmod' ? 'mod' : name };
        // Lower-case Greek letters are variables (italic); everything else is upright.
        if (name in SYMBOLS) return { type: /[α-ω]/.test(SYMBOLS[name]) ? 'var' : 'op', text: SYMBOLS[name] };
        return { type: 'unknown', text: `\\${name}` };
    };
    return group(null);
}

function render(nodes) {
    return nodes.map((node, key) => {
        switch (node.type) {
            case 'group': return <span key={key}>{render(node.body)}</span>;
            case 'var': return <i key={key}>{node.text}</i>;
            case 'num': case 'text': return <span key={key}>{node.text}</span>;
            case 'op': return <span key={key} className="tex-op">{node.text}</span>;
            case 'fn': return <span key={key} className="tex-fn">{node.text}</span>;
            case 'upright': return <span key={key} className="tex-text">{node.text}</span>;
            case 'bold': return <b key={key}>{render([node.body])}</b>;
            case 'overline': return <span key={key} className="tex-overline">{render([node.body])}</span>;
            case 'accent': return <span key={key}>{render([node.body])}{node.mark}</span>;
            case 'frac': return (
                <span key={key} className="tex-frac">
                    <span className="tex-frac__num">{render([node.num])}</span>
                    <span className="tex-frac__den">{render([node.den])}</span>
                </span>
            );
            case 'sqrt': return (
                <span key={key} className="tex-sqrt">
                    {node.index && <sup className="tex-sqrt__index">{node.index}</sup>}
                    <span aria-hidden="true">√</span><span className="tex-overline">{render([node.body])}</span>
                </span>
            );
            case 'scripts': return (
                <span key={key} className="tex-scripts">
                    {render([node.base])}
                    <span className="tex-scripts__stack">
                        {node.sup && <sup>{render([node.sup])}</sup>}
                        {node.sub && <sub>{render([node.sub])}</sub>}
                    </span>
                </span>
            );
            default: return <code key={key} className="tex-unknown">{node.text}</code>;
        }
    });
}

export default function Tex({ source, display = false }) {
    let body;
    try { body = render(parse(source)); } catch { body = source; }
    const Tag = display ? 'div' : 'span';
    return <Tag className={display ? 'tex tex--display' : 'tex'} role="math" aria-label={source} tabIndex={display ? 0 : undefined}>{body}</Tag>;
}

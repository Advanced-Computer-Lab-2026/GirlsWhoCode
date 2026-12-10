import { MOCHI_LIMITS, sendMessageSchema } from '../contracts.js';
import { STUDENT_ACTORS, toolContextSchema } from '../toolContracts.js';
import { academicCards } from '../history/academicCards.js';
import { provenanceSchema } from '../history/schemas.js';
import { buildSystemPrompt } from './systemPrompt.js';
import { requiresAcademicEvidence, plainAcademicText, unverifiedAcademicReply } from './academicEvidence.js';

export class AgentError extends Error {
    constructor(message, code = 'LLM_UNAVAILABLE', status = 503) {
        super(message);
        this.name = 'AgentError';
        this.code = code;
        this.status = status;
    }
}

const STOP_TEXT = 'I could not complete this request within the available execution limits. Please try a more specific question.';

// A deadline bounds the entire turn, even if a dependency ignores cancellation.
// Underlying tools must still cooperate; proposals must never perform academic writes.
async function bounded(work, signal) {
    if (signal.aborted) throw new AgentError('Mochi request timed out or was cancelled.');
    let onAbort;
    const abort = new Promise((_, reject) => {
        onAbort = () => reject(new AgentError('Mochi request timed out or was cancelled.'));
        signal.addEventListener('abort', onAbort, { once: true });
    });
    try {
        return await Promise.race([Promise.resolve().then(work), abort]);
    } finally {
        signal.removeEventListener('abort', onAbort);
    }
}

export function createAgentService({ provider, registry, limits = {}, maxInputBytes = 16000, publicChatOnly = false, proposalOnly = false, collectReadProvenance = false, academicMode = false, enforceEvidence = false, diagnostics } = {}) {
    if (typeof provider?.complete !== 'function' || typeof registry?.listForActor !== 'function'
        || typeof registry?.execute !== 'function') throw new TypeError('Provider and registry are required.');
    const settings = { ...MOCHI_LIMITS, ...limits };
    for (const key of ['MAX_TOOL_CALLS', 'MAX_ITERATIONS', 'REQUEST_TIMEOUT_MS']) {
        if (!Number.isSafeInteger(settings[key]) || settings[key] < 1 || settings[key] > MOCHI_LIMITS[key]) {
            throw new TypeError(`Invalid agent limit: ${key}`);
        }
    }
    if (!Number.isSafeInteger(maxInputBytes) || maxInputBytes < 1) throw new TypeError('Invalid input budget.');

    if (academicMode && (publicChatOnly || proposalOnly || !collectReadProvenance)) {
        throw new TypeError('Academic mode requires protected read provenance and no conflicting mode.');
    }

    // Timing only: no prompts, arguments, results, IDs or provider error text.
    async function timed(stage, iteration, work, signal, toolName) {
        const started = performance.now();
        let outcome = 'error';
        try {
            const value = await bounded(work, signal);
            outcome = stage === 'tool' && value?.success === false ? 'rejected' : 'ok';
            return value;
        } catch (error) {
            outcome = signal.aborted ? 'cancelled' : error?.code === 'RATE_LIMITED' ? 'rate_limited' : 'error';
            throw error;
        } finally {
            if (typeof diagnostics === 'function') {
                try {
                    diagnostics({ stage, iteration, outcome, elapsedMs: Math.round(performance.now() - started),
                        ...(toolName ? { toolName } : {}) });
                } catch { /* diagnostics must not affect execution */ }
            }
        }
    }

    // Ordinary history remains disabled. Public-only mode receives history from
    // a fail-closed server history service and must never expose academic tools.
    async function run({ message, pageContext, context, publicHistory = [], signal: externalSignal } = {}) {
        const identity = toolContextSchema.safeParse(context);
        if (!identity.success || (STUDENT_ACTORS.includes(identity.data.actor) && !identity.data.studentId)) {
            throw new AgentError('Valid authenticated context is required.', 'FORBIDDEN', 403);
        }
        const input = sendMessageSchema.safeParse({ message, pageContext });
        if (!input.success) throw new AgentError('Invalid chat message.', 'VALIDATION_ERROR', 400);
        const actor = identity.data.actor;
        const authorizedTools = registry.listForActor(actor);
        // This virtual, record-free choice returns server-authored capability text only.
        // It cannot execute a database operation or publish model-generated claims.
        const capabilityName = 'describe_mochi_capabilities';
        const tools = academicMode && enforceEvidence ? [...authorizedTools, {
            type: 'function', function: { name: capabilityName,
                description: 'Introduce Mochi or explain what it can help with. Use only for greetings, help and capability questions, never to answer a request for actual records or actions.',
                parameters: { type: 'object', properties: {}, additionalProperties: false } },
        }] : authorizedTools;
        if (publicChatOnly && tools.length !== 0) {
            throw new AgentError('Academic tools are not available in public-context mode.');
        }
        if (proposalOnly && tools.some(tool => !tool.function.name.startsWith('propose_'))) {
            throw new AgentError('Only proposal tools are available in proposal-only mode.');
        }
        const prior = (publicChatOnly || proposalOnly || academicMode) && Array.isArray(publicHistory)
            ? publicHistory.slice(-(academicMode && enforceEvidence ? 8 : MOCHI_LIMITS.MAX_HISTORY_MESSAGES)).filter(entry =>
                ['user', 'assistant'].includes(entry?.role) && typeof entry.content === 'string'
                && entry.content.length <= 20000).map(({ role, content }) => ({ role, content }))
            : [];
        const system = buildSystemPrompt({ actor, limitedMode: publicChatOnly || proposalOnly || academicMode }) + (publicChatOnly
            ? '\nAcademic record tools are currently unavailable. Explicitly say so when asked for university records or actions. Only general conversation is supported; do not invent or claim verified academic information.' : proposalOnly ? '\nOnly the listed proposal tools are available. Academic read tools are not available. When introducing yourself or describing your capabilities, explicitly distinguish general conversation and the currently listed proposal tools from unavailable academic read features. If no proposal tools are listed, only general conversation is supported. Ask for missing real IDs and dates instead of guessing. Never claim an action was executed or attempt to confirm it in chat.' : academicMode ? '\nOnly the supplied tools are available. For greetings or questions about what you can help with, use describe_mochi_capabilities if supplied. Retrieve current authorized records before answering academic questions. Use actual IDs from read results for proposals. When resolve_academic_term is available, use it to resolve a named term or the unique active term before calling tools that require termId. Never ask users for internal database IDs when a lookup tool can resolve them. Ask for the academic year and season if ambiguous; never claim to list terms unless an authorized listing tool is available. Use internal database IDs only in tool arguments, not in user-facing replies. Never invent IDs or claim an action was executed. Resolve implicit references in follow-up questions using prior conversation (including the student, course, term or set of records already discussed). Even if the answer seems obvious from prior messages, call the appropriate authorized read tool again before answering a record-dependent follow-up. Prior conversation is context only, not current academic evidence. For multi-part requests retrieve each necessary dataset. A result with uiCardsContainSummaryOnly true has metrics but no displayed record list: include requested verified names and university numbers in the text, and disclose truncation. Some statistics cards also include an explicitly indicated student list. Never claim a list is in a card unless its actual content supports that claim. For current academic term configuration, use get_academic_terms with activeOnly true when that tool is supplied. Do not retrieve all terms unless asked.' : '');
        let historyCount = prior.length;
        const messages = [
            { role: 'system', content: system },
            ...prior,
            { role: 'user', content: input.data.pageContext
                ? JSON.stringify({ message: input.data.message, pageContext: input.data.pageContext })
                : input.data.message },
        ];
        // Discard oldest context first rather than rejecting a valid short message
        // merely because previous messages consume the input budget.
        while ((publicChatOnly || proposalOnly || academicMode) && messages.length > 2
            && (Buffer.byteLength(JSON.stringify({ messages, tools }), 'utf8') > maxInputBytes
                || (academicMode && enforceEvidence && Buffer.byteLength(JSON.stringify(messages.slice(1, -1)), 'utf8') > 6000))) {
            messages.splice(1, 1);
            historyCount--;
        }
        const timeout = AbortSignal.timeout(settings.REQUEST_TIMEOUT_MS);
        const signal = externalSignal ? AbortSignal.any([timeout, externalSignal]) : timeout;
        const cards = [];
        const references = new Map();
        let readProvenanceComplete = true;
        let successfulReads = 0;
        const toolNames = [];
        const successfulToolNames = new Set();
        const seenIds = new Set();
        const usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
        let calls = 0;
        let iterations = 0;
        let hadToolFailure = false;
        let retriedMissingEvidence = false;
        let requireNextTool = false;
        // Conservative classification for future persistence. No protected turn may be
        // replayed until the team agrees on record-specific provenance and revalidation.
        function result(content, pendingAction = null, stopReason = 'completed') {
            return { content, cards: cards.slice(0, 20), pendingAction, usage, iterations,
                toolCalls: calls, stopReason, requiresPermissionRevalidation: (!publicChatOnly && !proposalOnly && !academicMode) || calls > 0,
                executedToolNames: [...toolNames],
                ...(collectReadProvenance ? { readProvenanceComplete, successfulReads,
                    readProvenance: readProvenanceComplete && references.size
                        ? { kind: 'protected', references: [...references.values()] } : null } : {}) };
        }
        for (; iterations < settings.MAX_ITERATIONS;) {
            if (signal.aborted) throw new AgentError('Mochi request timed out or was cancelled.');
            // Trim only old, already authorized context; never current tool evidence.
            while (historyCount > 0 && Buffer.byteLength(JSON.stringify({ messages, tools }), 'utf8') > maxInputBytes) {
                messages.splice(1, 1);
                historyCount--;
            }
            // Byte budget is a conservative payload bound, not a provider token count.
            if (Buffer.byteLength(JSON.stringify({ messages, tools }), 'utf8') > maxInputBytes) {
                return result(STOP_TEXT, null, 'input_limit');
            }
            let response;
            try {
                response = await timed('provider', iterations + 1, () => provider.complete({ messages: structuredClone(messages), tools: structuredClone(tools), historyMessageCount: historyCount, toolChoice: requireNextTool ? 'required' : 'auto', signal }), signal);
                requireNextTool = false;
            } catch (error) {
                if (error?.payloadTooLarge === true && !signal.aborted) {
                    cards.length = 0;
                    return result('There is too much information to process in one reply. Please narrow your question to a specific term, student or smaller set of records.', null, 'provider_payload_limit');
                }
                throw error;
            }
            iterations += 1;
            for (const key of Object.keys(usage)) {
                const count = response?.usage?.[key];
                if (Number.isSafeInteger(count) && count >= 0) usage[key] += count;
            }
            if (!response || !Array.isArray(response.toolCalls) || typeof response.content !== 'string') {
                throw new AgentError('The LLM returned an invalid response.');
            }
            if (response.toolCalls.length === 0) {
                if (response.finishReason !== 'stop' || !response.content.trim()) {
                    return result(STOP_TEXT, null, 'incomplete_response');
                }
                // Do not present a model-generated answer after failed-only retrieval.
                if (hadToolFailure) return result('I could not verify all the requested academic information. Please refine your question or try again.', null, 'tool_failure');
                const onlyTermLookup = successfulToolNames.size === 1 && successfulToolNames.has('resolve_academic_term');
                const onlyStudentLookup = successfulToolNames.size === 1 && successfulToolNames.has('find_advising_student');
                // Production never releases ungrounded model prose, regardless of wording/language.
                // Greetings have a fixed, non-record response; clarification remains safe.
                const greeting = /^(?:hi|hello|hey|thanks|thank you)[.! ]*$/i.test(input.data.message.trim());
                if (academicMode && enforceEvidence && !references.size && greeting) {
                    return result('Hello! I can help you check your authorized university records. What would you like to look up?');
                }
                const needsRecords = enforceEvidence || requiresAcademicEvidence(input.data.message, response.content);
                const termQuestion = /\b(?:academic terms?|registration deadline|teaching dates|term (?:dates|start|end))\b/i.test(input.data.message) && !/\b(?:courses?|offerings?|schedule|requests?|students?|grades?|gpa|create|publish)\b/i.test(input.data.message);
                const lookupQuestion = /^(?:find|search for|look up)\b/i.test(input.data.message) && !/\b(?:academic records?|gpa|grades?|courses?|schedule|workflow)\b/i.test(input.data.message);
                if (academicMode && needsRecords && (!references.size || !readProvenanceComplete || (onlyTermLookup && !termQuestion) || (onlyStudentLookup && !lookupQuestion))) {
                    // Retry once when a contextual draft lacks fresh evidence.
                    // Never trust the rejected prose or old conversation text as evidence.
                    if (enforceEvidence && !retriedMissingEvidence && calls === 0
                        && tools.length > 0
                        && iterations + 1 < settings.MAX_ITERATIONS) {
                        retriedMissingEvidence = true;
                        requireNextTool = true;
                        messages[0] = { ...messages[0], content: `${messages[0].content}\n\nThe previous attempt did not retrieve verified records in this turn. Resolve references in the latest user message using the conversation context, then call the appropriate authorized tool now to retrieve fresh records. Do not answer from earlier assistant text alone. For a greeting or capability question, select describe_mochi_capabilities instead. If no appropriate tool exists, do not guess.` };
                        continue;
                    }
                    cards.length = 0;
                    return result(unverifiedAcademicReply(input.data.message, actor), null, 'unverified_academic_response');
                }
                const content = academicMode ? plainAcademicText(response.content.replace(/\b[0-9a-f]{24}\b/gi, '[internal reference]')) : response.content;
                return result(content.slice(0, 20000));
            }
            if (publicChatOnly) throw new AgentError('Academic tools are not available yet.');
            if (response.finishReason !== 'tool_calls' || response.toolCalls.length !== 1) {
                throw new AgentError('The LLM returned an unsupported tool-call response.');
            }
            if (calls >= settings.MAX_TOOL_CALLS) return result(STOP_TEXT, null, 'tool_limit');
            const call = response.toolCalls[0];
            if (!call || typeof call.id !== 'string' || !call.id || call.id.length > 200
                || typeof call.name !== 'string' || !call.name || call.name.length > 64
                || typeof call.arguments !== 'string' || seenIds.has(call.id)) {
                throw new AgentError('The LLM returned an invalid or duplicate tool call.');
            }
            if (academicMode && enforceEvidence && call.name === capabilityName) {
                let args;
                try { args = JSON.parse(call.arguments); } catch { args = null; }
                if (calls !== 0 || !args || typeof args !== 'object' || Array.isArray(args) || Object.keys(args).length !== 0) {
                    cards.length = 0;
                    return result(unverifiedAcademicReply(input.data.message, actor), null, 'unverified_academic_response');
                }
                const labels = authorizedTools.map(tool => tool.function.name.replace(/^get_/, '').replaceAll('_', ' '));
                return result(`Hello! I’m Mochi, your academic assistant. I can help with the following features available to your role:\n${labels.map(label => `• ${label}`).join('\n')}\nAny proposed changes require your explicit confirmation. Ask me what you would like to check.`);
            }
            seenIds.add(call.id);
            calls += 1;
            // Registry is the authority, including for calls the model invents.
            let output = await timed('tool', iterations, () => registry.execute(call, identity.data, { signal }), signal, tools.some(tool => tool.function.name === call.name) ? call.name : 'unregistered');
            toolNames.push(call.name);
            if (output.success && collectReadProvenance && !output.pendingAction) {
                const data = output.data;
                const parsed = provenanceSchema.safeParse(data?.provenance);
                // Read results are supplied by registered server tools, not by the model.
                // Fail closed on missing or malformed metadata, including oversized unions.
                const next = new Map(references);
                if (parsed.success && parsed.data.kind === 'protected') {
                    for (const ref of parsed.data.references) {
                        next.set(JSON.stringify([ref.resource, ref.recordId, ref.permission]), ref);
                    }
                }
                if (!parsed.success || !data || typeof data !== 'object' || Array.isArray(data)
                    || next.size > 100 || (parsed.data.kind === 'public' && output.cards.length)) {
                    readProvenanceComplete = false;
                    output = { success: false, error: { code: 'INTERNAL_ERROR' } };
                } else {
                    for (const [key, ref] of next) references.set(key, ref);
                    successfulReads += 1;
                    if (parsed.data.kind === 'protected') successfulToolNames.add(call.name);
                    const { provenance, ...providerData } = data;
                    output = { ...output, data: providerData, cards: academicCards(output.cards, parsed.data, identity.data.actor, data.term?.id) };
                }
            }
            if (output.success) {
                cards.push(...output.cards);
                if (output.pendingAction) {
                    // Stop immediately. No second proposal or write can be triggered in this turn.
                    // Use backend-generated preview rather than an LLM claim of success.
                    return result(`${output.pendingAction.summary}\n\nPlease explicitly confirm or cancel this proposed action.`, output.pendingAction, 'confirmation_required');
                }
            } else {
                hadToolFailure = true;
                // Known terminal validation failures need no extra provider call.
                // Never relay raw tool errors or model-generated claims of success.
                if (academicMode && call.name === 'propose_slot_change_request'
                    && output.error.code === 'SLOT_CHANGE_ALREADY_PENDING' && readProvenanceComplete
                    && [...references.values()].some(ref => ref.resource === 'mochi-student-schedule')) {
                    return result('You already have a pending slot-change request for this session. Withdraw the existing request or choose another session before preparing a new request.', null, 'tool_failure');
                }
                if (academicMode && output.error.code === 'FORBIDDEN') {
                    cards.length = 0;
                    return result('Your current role or assigned scope does not permit this operation. No records were changed.', null, 'permission_denied');
                }
                if (academicMode && output.error.code === 'STUDENT_SELECTION_REQUIRED') {
                    return result('I could not identify one authorized student. Please provide the exact university student number or full name.', null, 'student_selection_required');
                }
                if (academicMode && output.error.code === 'TERM_SELECTION_REQUIRED') {
                    return result('I could not identify a unique academic term. Please specify the academic year and season.', null, 'term_selection_required');
                }
            }
            messages.push({ role: 'assistant', content: response.content || null,
                tool_calls: [{ id: call.id, type: 'function', function: { name: call.name, arguments: call.arguments } }] });
            // Card contents stay in the UI; expose only a boolean presentation hint.
            messages.push({ role: 'tool', tool_call_id: call.id,
                content: JSON.stringify(output.success ? { success: true, data: output.data, uiCardsAttached: output.cards.length > 0, uiCardsContainSummaryOnly: output.cards.length > 0 && output.cards.every(card => card.type === 'statistics' && !card.data.students) } : { success: false, error: { code: output.error.code, message: 'The tool could not complete the request.' } }) });
        }
        return result(STOP_TEXT, null, 'iteration_limit');
    }
    return Object.freeze({ run });
}

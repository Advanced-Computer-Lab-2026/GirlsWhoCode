import { MOCHI_LIMITS, sendMessageSchema } from '../contracts.js';
import { STUDENT_ACTORS, toolContextSchema } from '../toolContracts.js';
import { academicCards } from '../history/academicCards.js';
import { provenanceSchema } from '../history/schemas.js';
import { buildSystemPrompt } from './systemPrompt.js';
import { requiresAcademicEvidence, plainAcademicText, unverifiedAcademicReply, safeToolMessage } from './academicEvidence.js';
import { termProposalInputsSupplied, publicationSelectionSupplied } from './proposalInputEvidence.js';
import { mergeAcademicCards } from '../history/mergeAcademicCards.js';
import { NAVIGATION_TARGETS, allowed as navigationAllowed } from '../tools/read/navigationTargets.js';
import { CAPABILITIES, recordFreeTools, isRecordFreeTool, recordFreeReply, isHelpRequest, requestsProposal, describesBlockedAction, requestedGroupMissing, CLARIFY_ACTION, adminClarificationCode, adminClarificationTool, adminProposalCode } from './recordFreeResponses.js';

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
    async function run({ message, pageContext, context, publicHistory = [], maxReadReferences = 100, signal: externalSignal } = {}) {
        const identity = toolContextSchema.safeParse(context);
        if (!identity.success || (STUDENT_ACTORS.includes(identity.data.actor) && !identity.data.studentId)) {
            throw new AgentError('Valid authenticated context is required.', 'FORBIDDEN', 403);
        }
        const input = sendMessageSchema.safeParse({ message, pageContext });
        if (!input.success) throw new AgentError('Invalid chat message.', 'VALIDATION_ERROR', 400);
        const actor = identity.data.actor;
        if (!Number.isSafeInteger(maxReadReferences) || maxReadReferences < 1 || maxReadReferences > 100) throw new AgentError('Invalid protected context budget.');
        const authorizedTools = registry.listForActor(actor).map(tool => {
            if (tool.function.name !== 'open_academic_page') return tool;
            const schema = structuredClone(tool.function.parameters);
            schema.properties.target.enum = Object.keys(NAVIGATION_TARGETS).filter(target => navigationAllowed(actor, target));
            return { ...tool, function: { ...tool.function, parameters: schema } };
        });
        // This virtual, record-free choice returns server-authored capability text only.
        // It cannot execute a database operation or publish model-generated claims.
        const tools = academicMode && enforceEvidence ? [...authorizedTools, ...recordFreeTools, ...(actor === 'administrator' && authorizedTools.some(t => t.function.name.startsWith('propose_')) ? [adminClarificationTool] : [])] : authorizedTools;
        const expectsProposal = academicMode && enforceEvidence && requestsProposal(input.data.message)
            && authorizedTools.some(tool => tool.function.name.startsWith('propose_'));
        const helpReply = academicMode && enforceEvidence && isHelpRequest(input.data.message)
            ? recordFreeReply(CAPABILITIES, {}, input.data.message, authorizedTools) : null;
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
        const currentDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
        const system = buildSystemPrompt({ actor, limitedMode: publicChatOnly || proposalOnly || academicMode }) + (academicMode ? `\nCurrent calendar date in Africa/Cairo: ${currentDate}.` : '') + (publicChatOnly
            ? '\nAcademic record tools are currently unavailable. Explicitly say so when asked for university records or actions. Only general conversation is supported; do not invent or claim verified academic information.' : proposalOnly ? '\nOnly the listed proposal tools are available. Academic read tools are not available. When introducing yourself or describing your capabilities, explicitly distinguish general conversation and the currently listed proposal tools from unavailable academic read features. If no proposal tools are listed, only general conversation is supported. Ask for missing real IDs and dates instead of guessing. Never claim an action was executed or attempt to confirm it in chat.' : academicMode ? '\nUse describe_mochi_capabilities only for greetings/help. For general academic definitions choose explain_academic_concept; for unavailable or unauthorized requests choose explain_mochi_limitation, never an unrelated academic tool. For explicit generic navigation choose open_academic_page; for a named student’s academic records use open_student_academic_records with the authorized student identifier, not the directory. For missing Administrator proposal inputs use clarify_academic_action. When the user requests a proposal, complete the authorized proposal step after the required reads, or explain the verified blocker; a list of records alone is not completion. Resolve follow-up references (student, course, term or record set) from history, then retrieve fresh evidence. Use actual read-result IDs for tool arguments/proposals, never display internal IDs. For tools requiring termId, resolve the named or unique active term with resolve_academic_term; if ambiguous ask for academic year and season. Tools with an optional termId may use their documented active-term default without a separate lookup. Never claim to list terms without a listing tool. For current term configuration use get_academic_terms(activeOnly=true) when supplied; list all terms only if asked. uiCardsContainSummaryOnly means metrics without a displayed record list: include requested verified names/university numbers and disclose truncation. Claim a list is displayed only if the card contains it.' : '');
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
        const unresolvedFailures = new Map();
        let retriedProposal = false;
        let safeFailureCode;
        let navigationReply;
        let retriedMissingEvidence = false;
        let requireNextTool = false;
        // Conservative classification for future persistence. No protected turn may be
        // replayed until the team agrees on record-specific provenance and revalidation.
        function result(content, pendingAction = null, stopReason = 'completed') {
            return { content, cards: mergeAcademicCards(cards).slice(0, 20), pendingAction, usage, iterations,
                toolCalls: calls, stopReason, requiresPermissionRevalidation: (!publicChatOnly && !proposalOnly && !academicMode) || calls > 0,
                executedToolNames: [...toolNames],
                ...(safeFailureCode ? { safeFailureCode } : {}),
                ...(collectReadProvenance ? { readProvenanceComplete, successfulReads,
                    readProvenance: readProvenanceComplete && references.size
                        ? { kind: 'protected', references: [...references.values()] } : null } : {}) };
        }
        if (signal.aborted) throw new AgentError('Mochi request timed out or was cancelled.');
        if (helpReply) return result(helpReply);
        const partialReadFailures = new Map();
        const verifiedOfferings = new Map();
        const verifiedProfiles = new Map();
        const userProposalText = [...prior.filter(entry => entry.role === 'user').map(entry => entry.content), input.data.message].join('\n');
        function partialReply(content) {
            const warnings = [...new Set(partialReadFailures.values())].map(code => safeToolMessage(code) || 'One requested academic dataset could not be verified.');
            return result(`${content}${warnings.length ? `\n\nUnavailable information: ${warnings.join(' ')}` : ''}`.slice(0, 20000), null, 'partial_completed');
        }
        function limitedResult(reason) {
            if (academicMode && enforceEvidence && readProvenanceComplete && references.size && cards.length && !expectsProposal) {
                return partialReply('I retrieved the records shown below, but could not complete the entire analysis within the available limits.');
            }
            if (partialReadFailures.size && !references.size) {
                const code = [...partialReadFailures.values()].at(-1);
                const safe = safeToolMessage(code);
                if (safe) { safeFailureCode = code; cards.length = 0; return result(safe, null, 'safe_tool_rejection'); }
            }
            return result(STOP_TEXT, null, reason);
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
                return limitedResult('input_limit');
            }
            let response;
            try {
                const offeredTools = !isHelpRequest(input.data.message) ? tools.filter(tool => tool.function.name !== CAPABILITIES) : tools;
                response = await timed('provider', iterations + 1, () => provider.complete({ messages: structuredClone(messages), tools: structuredClone(offeredTools), historyMessageCount: historyCount, toolChoice: requireNextTool ? 'required' : 'auto', signal }), signal);
                requireNextTool = false;
            } catch (error) {
                if (error?.payloadTooLarge === true && !signal.aborted) {
                    cards.length = 0;
                    return result('There is too much information to process in one reply. Please narrow your question to a specific term, student or smaller set of records.', null, 'provider_payload_limit');
                }
                if (academicMode && enforceEvidence && !externalSignal?.aborted && error?.code === 'LLM_UNAVAILABLE' && references.size && readProvenanceComplete && cards.length && !expectsProposal) {
                    return limitedResult('provider_interrupted');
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
                    return limitedResult('incomplete_response');
                }
                // Do not present a model-generated answer after failed-only retrieval.
                if (unresolvedFailures.size) {
                    const code = [...unresolvedFailures.values()].at(-1);
                    const safe = academicMode && safeToolMessage(code);
                    if (safe) { safeFailureCode = code; cards.length = 0; return result(safe, null, 'safe_tool_rejection'); }
                    return result('I could not verify all the requested academic information. Please refine your question or try again.', null, 'tool_failure');
                }
                if (partialReadFailures.size && (!references.size || !readProvenanceComplete || [...successfulToolNames].every(name => ['resolve_academic_term','find_advising_student'].includes(name)))) {
                    const code = [...partialReadFailures.values()].at(-1);
                    const safe = safeToolMessage(code);
                    if (safe) { safeFailureCode = code; cards.length = 0; return result(safe, null, 'safe_tool_rejection'); }
                }
                // A navigation-only read is not evidence for academic claims.
                if (navigationReply && successfulToolNames.size === 1 && (successfulToolNames.has('open_academic_page') || successfulToolNames.has('open_student_academic_records'))) {
                    return result(navigationReply);
                }
                if (expectsProposal && references.size && !describesBlockedAction(response.content)) {
                    if (!retriedProposal && iterations + 1 < settings.MAX_ITERATIONS && calls < settings.MAX_TOOL_CALLS) {
                        retriedProposal = true;
                        messages[0] = { ...messages[0], content: `${messages[0].content}\nThe latest user instruction requests an academic operation, but only reads have completed. Use a suitable authorized proposal tool with verified IDs if the operation is eligible; otherwise state the verified blocker. Do not merely list records or claim execution.` };
                        continue;
                    }
                    const clarification = actor === 'administrator' && /\b(?:publish|unpublish|publication)\b/i.test(input.data.message) ? 'PUBLICATION_DETAILS_REQUIRED'
                        : actor === 'administrator' && /\b(?:create|add)\b.*\bacademic term\b/i.test(input.data.message) ? 'TERM_CREATION_DETAILS_REQUIRED' : null;
                    if (clarification) { safeFailureCode = clarification; cards.length = 0; return result(safeToolMessage(clarification), null, 'safe_tool_rejection'); }
                    cards.length = 0;
                    return result('I retrieved academic information but could not prepare the requested operation. No academic action was executed. Please check the target and try again.', null, 'proposal_not_prepared');
                }
                const onlyTermLookup = successfulToolNames.size === 1 && successfulToolNames.has('resolve_academic_term');
                const onlyStudentLookup = successfulToolNames.size === 1 && successfulToolNames.has('find_advising_student');
                // Production never releases ungrounded model prose, regardless of wording/language.
                // Greetings have a fixed, non-record response; clarification remains safe.
                const greeting = /^(?:hi|hello|hey|thanks|thank you)[.! ]*$/i.test(input.data.message.trim());
                if (academicMode && enforceEvidence && !references.size && greeting) {
                    return result('Hello! I can help you check your authorized university records. What would you like to look up?');
                }
                const needsRecords = enforceEvidence || requiresAcademicEvidence(input.data.message, response.content);
                const termQuestion = /\b(?:academic terms?|deadlines?|teaching dates|term (?:dates|start|end))\b/i.test(input.data.message) && !/\b(?:courses?|offerings?|requests?|students?|grades?|gpa|create|publish|prioriti[sz]e|pending|workflow|conflicts?)\b/i.test(input.data.message);
                const lookupQuestion = /^(?:find|search for|look up)\b/i.test(input.data.message) && !/\b(?:academic records?|gpa|grades?|courses?|schedule|workflow)\b/i.test(input.data.message);
                if (academicMode && needsRecords && (!references.size || !readProvenanceComplete || (onlyTermLookup && !termQuestion) || (onlyStudentLookup && !lookupQuestion))) {
                    // Retry once when a contextual draft lacks fresh evidence.
                    // Never trust the rejected prose or old conversation text as evidence.
                    if (enforceEvidence && !retriedMissingEvidence && readProvenanceComplete
                        && (calls === 0 || onlyTermLookup || onlyStudentLookup)
                        && calls < settings.MAX_TOOL_CALLS
                        && tools.length > 0
                        && iterations + 1 < settings.MAX_ITERATIONS) {
                        retriedMissingEvidence = true;
                        requireNextTool = true;
                        messages[0] = { ...messages[0], content: `${messages[0].content}\n\nThe previous attempt did not retrieve enough verified records to answer this request. A term or student lookup alone does not answer a request for their schedule, grades or other records. Preserve successful lookup results and use their real IDs for the next read. Resolve references in the latest user message using the conversation context, then call the appropriate authorized tool now to retrieve fresh records. Do not answer from earlier assistant text alone. For a general definition use explain_academic_concept. If no appropriate authorized tool exists, use explain_mochi_limitation. Never select unrelated tools or invent records.` };
                        continue;
                    }
                    cards.length = 0;
                    return result(unverifiedAcademicReply(input.data.message, actor), null, 'unverified_academic_response');
                }
                const content = academicMode ? plainAcademicText(response.content.replace(/\b[0-9a-f]{24}\b/gi, '[internal reference]')) : response.content;
                if (partialReadFailures.size) {
                    if (references.size && readProvenanceComplete && !onlyTermLookup && !onlyStudentLookup) return partialReply(content);
                    const code = [...partialReadFailures.values()].at(-1);
                    const safe = safeToolMessage(code);
                    if (safe) { safeFailureCode = code; cards.length = 0; return result(safe, null, 'safe_tool_rejection'); }
                }
                return result(content.slice(0, 20000));
            }
            if (publicChatOnly) throw new AgentError('Academic tools are not available yet.');
            if (response.finishReason !== 'tool_calls' || response.toolCalls.length !== 1) {
                throw new AgentError('The LLM returned an unsupported tool-call response.');
            }
            if (calls >= settings.MAX_TOOL_CALLS) return limitedResult('tool_limit');
            const call = response.toolCalls[0];
            if (!call || typeof call.id !== 'string' || !call.id || call.id.length > 200
                || typeof call.name !== 'string' || !call.name || call.name.length > 64
                || typeof call.arguments !== 'string' || seenIds.has(call.id)) {
                throw new AgentError('The LLM returned an invalid or duplicate tool call.');
            }
            if (academicMode && enforceEvidence && isRecordFreeTool(call.name)) {
                let args;
                try { args = JSON.parse(call.arguments); } catch { args = null; }
                if (call.name === CLARIFY_ACTION && actor === 'administrator' && args && Object.keys(args).length === 1) {
                    const code = adminClarificationCode(args.operation);
                    const toolName = args.operation === 'create_term' ? 'propose_academic_term_creation' : 'propose_course_publication_change';
                    if (code && authorizedTools.some(t => t.function.name === toolName)) {
                        safeFailureCode = code; cards.length = 0; return result(safeToolMessage(code), null, 'safe_tool_rejection');
                    }
                }
                const adminHint = actor === 'administrator' && call.name === 'explain_mochi_limitation' && args?.reason === 'clarification' && expectsProposal
                    ? (/\b(?:publish|unpublish|publication)\b/i.test(input.data.message) ? 'PUBLICATION_DETAILS_REQUIRED' : /\b(?:create|add)\b.*\bacademic term\b/i.test(input.data.message) ? 'TERM_CREATION_DETAILS_REQUIRED' : null) : null;
                if (adminHint) { safeFailureCode = adminHint; cards.length = 0; return result(safeToolMessage(adminHint), null, 'safe_tool_rejection'); }
                const text = recordFreeReply(call.name, args, input.data.message, authorizedTools);
                if (partialReadFailures.size && !references.size) {
                    const code = [...partialReadFailures.values()].at(-1);
                    const safe = safeToolMessage(code);
                    if (safe) { safeFailureCode = code; cards.length = 0; return result(safe, null, 'safe_tool_rejection'); }
                }
                if (calls === 0 && text) return result(text);
                if (partialReadFailures.size && references.size && readProvenanceComplete && cards.length && text) return partialReply(text);
                cards.length = 0;
                if (!text && call.name === CAPABILITIES && !retriedMissingEvidence && calls === 0 && iterations + 1 < settings.MAX_ITERATIONS) {
                    retriedMissingEvidence = true;
                    requireNextTool = true;
                    messages[0] = { ...messages[0], content: `${messages[0].content}\nThe latest request is not a greeting or capability question. Choose the appropriate authorized tool or explain the limitation.` };
                    continue;
                }
                // A record-free choice after a protected read cannot authorize arbitrary prose.
                // Its server-authored text is safe, but keep the acquired provenance.
                return result(text || unverifiedAcademicReply(input.data.message, actor), null, text ? 'completed' : 'unverified_academic_response');
            }
            seenIds.add(call.id);
            calls += 1;
            // Registry is the authority, including for calls the model invents.
            // Incomplete administrator input is a clarification, not an academic failure.
            if (academicMode && enforceEvidence && actor === 'administrator' && authorizedTools.some(t => t.function.name === call.name)) {
                let args; try { args = JSON.parse(call.arguments); } catch { args = null; }
                const missing = call.name === 'propose_academic_term_creation' ? !termProposalInputsSupplied(args, userProposalText)
                    : call.name === 'propose_course_publication_change' ? !publicationSelectionSupplied(args, verifiedOfferings, userProposalText) : false;
                if (missing) {
                    safeFailureCode = adminProposalCode(call.name); cards.length = 0;
                    return result(safeToolMessage(safeFailureCode), null, 'safe_tool_rejection');
                }
            }
            let output = await timed('tool', iterations, () => academicMode && call.name === 'propose_slot_change_request'
                && authorizedTools.some(t => t.function.name === call.name) && requestedGroupMissing(input.data.message, call.arguments)
                ? { success: false, error: { code: 'PREFERENCE_REQUIRED' } }
                : registry.execute(call, identity.data, { signal }), signal, tools.some(tool => tool.function.name === call.name) ? call.name : 'unregistered');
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
                    || (parsed.data.kind === 'public' && output.cards.length)) {
                    readProvenanceComplete = false;
                    output = { success: false, error: { code: 'INTERNAL_ERROR' } };
                } else if (next.size > maxReadReferences) {
                    // Do not expose or add evidence that cannot be safely persisted.
                    if (!references.size) readProvenanceComplete = false;
                    output = { success: false, error: { code: 'RESULT_TOO_LARGE' } };
                } else {
                    for (const [key, ref] of next) references.set(key, ref);
                    successfulReads += 1;
                    if (parsed.data.kind === 'protected') successfulToolNames.add(call.name);
                    const { provenance, ...providerData } = data;
                    if (call.name === 'get_student_academic_profile' && ['advisor','coordinator'].includes(actor) && parsed.data.kind === 'protected' && parsed.data.references.some(ref => ref.recordId === providerData.studentId && ref.resource.startsWith('mochi-staff-student:profile:'))) {
                        verifiedProfiles.set(providerData.studentId, { fullName: providerData.fullName, studentNumber: providerData.studentNumber, gpa: providerData.gpa, completedHours: providerData.completedHours });
                        if (verifiedProfiles.size > 1) {
                            const profiles = [...verifiedProfiles.values()];
                            providerData.verifiedComparison = { gpaOrder: profiles.filter(row => Number.isFinite(row.gpa)).sort((a,b) => a.gpa - b.gpa), completedHoursOrder: profiles.filter(row => Number.isFinite(row.completedHours)).sort((a,b) => b.completedHours - a.completedHours), explanation: 'GPA is ordered from best (lowest) to worst (highest); credit hours are ordered from highest to lowest. Equal numeric values are ties.' };
                        }
                    }
                    if (actor === 'administrator' && ['get_course_offerings','get_unpublished_course_offerings'].includes(call.name) && Array.isArray(providerData.offerings)) {
                        for (const offering of providerData.offerings) if (parsed.data.kind === 'protected' && parsed.data.references.some(ref => ref.recordId === offering.offeringId && /^mochi-operations:(offerings|unpublished):/.test(ref.resource))) verifiedOfferings.set(offering.offeringId, offering);
                    }
                    output = { ...output, data: providerData, cards: academicCards(output.cards, parsed.data, identity.data.actor, data.term?.id) };
                }
            }
            if (output.success) {
                unresolvedFailures.delete(call.name);
                partialReadFailures.delete(call.name);
                // The final, purpose-specific alternatives card supersedes its prerequisite timetable.
                if (call.name === 'get_slot_alternatives' && output.cards.some(card => card.type === 'academic_detail') && !/\b(?:show|list|display)\b[^.!?]*\b(?:weekly |full )?schedule\b/i.test(input.data.message)) {
                    for (let i = cards.length - 1; i >= 0; i--) if (cards[i].type === 'schedule') cards.splice(i, 1);
                }
                if ((call.name === 'open_academic_page' && output.cards.some(card => card.type === 'navigation')) || call.name === 'open_student_academic_records') {
                    navigationReply = 'Use the link below to open the requested page.';
                }
                for (const card of output.cards) if (!cards.some(existing => JSON.stringify(existing) === JSON.stringify(card))) cards.push(card);
                if (output.pendingAction) {
                    // Stop immediately. No second proposal or write can be triggered in this turn.
                    // Use backend-generated preview rather than an LLM claim of success.
                    return result('Please explicitly confirm or cancel this proposed action.', output.pendingAction, 'confirmation_required');
                }
            } else {
                unresolvedFailures.set(call.name, output.error.code);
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
                const clarification = actor === 'administrator' && authorizedTools.some(t => t.function.name === call.name) && output.error.code === 'VALIDATION_ERROR' ? adminProposalCode(call.name) : null;
                if (clarification) { safeFailureCode = clarification; cards.length = 0; return result(safeToolMessage(clarification), null, 'safe_tool_rejection'); }
                // Domain-state errors cannot be fixed by guessing another ID or bypassing policy.
                const safe = academicMode && safeToolMessage(output.error.code);
                if (safe && output.error.code !== 'PREFERENCE_REQUIRED') {
                    const independentReads = authorizedTools.some(t => t.function.name !== call.name && !t.function.name.startsWith('propose_') && t.function.name !== 'open_academic_page');
                    if (academicMode && enforceEvidence && independentReads && !call.name.startsWith('propose_') && ['DRAFT_NOT_EDITABLE','ADVISING_DRAFT_REQUIRED','NOT_FOUND','STUDENT_NOT_FOUND','SCHEDULE_NOT_FOUND','SCHEDULE_NOT_VISIBLE','ACADEMIC_DATA_INCOMPLETE','RESULT_TOO_LARGE'].includes(output.error.code) && iterations < settings.MAX_ITERATIONS) {
                        unresolvedFailures.delete(call.name);
                        partialReadFailures.set(call.name, output.error.code);
                        messages[0] = { ...messages[0], content: `${messages[0].content}\nA read was unavailable. Do not retry the same target blindly or invent its data. Continue independent requested authorized reads, or finish with the verified results and the limitation. If searching for an open draft, use the openDraftOnly lookup.` };
                    } else {
                        safeFailureCode = output.error.code; cards.length = 0;
                        return result(safe, null, 'safe_tool_rejection');
                    }
                }
            }
            messages.push({ role: 'assistant', content: response.content || null,
                ...(provider.name === 'gemini' && response.geminiContent ? { geminiContent: response.geminiContent } : {}),
                tool_calls: [{ id: call.id, type: 'function', function: { name: call.name, arguments: call.arguments } }] });
            // Card contents stay in the UI; expose only a boolean presentation hint.
            messages.push({ role: 'tool', tool_call_id: call.id,
                content: JSON.stringify(output.success ? { success: true, data: output.data, uiCardsAttached: output.cards.length > 0, detailCardCoverage: output.cards.filter(card => card.type === 'academic_detail').map(card => ({ kind: card.data.kind, total: card.data.total, displayed: card.data.rows.length })), uiCardsContainSummaryOnly: output.cards.length > 0 && output.cards.every(card => card.type === 'statistics' && !card.data.students) } : { success: false, error: { code: output.error.code, message: safeToolMessage(output.error.code) || 'The tool could not complete the request.' } }) });
        }
        return limitedResult('iteration_limit');
    }
    return Object.freeze({ run });
}

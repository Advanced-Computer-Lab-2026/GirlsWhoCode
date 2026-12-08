import { actorSchema } from '../contracts.js';
import {
    defineTool,
    getToolInputJsonSchema,
    isToolAllowed,
    STUDENT_ACTORS,
    toolContextSchema,
    toolFailure,
    toolResultSchema,
} from '../toolContracts.js';

// Only these proposal tools may be exposed. Actual academic writes belong
// exclusively to the separate confirmation service.
const PROPOSALS = Object.freeze({
    propose_slot_change_request: {
        actor: 'advising_student', type: 'SUBMIT_SLOT_CHANGE_REQUEST',
    },
    propose_slot_change_withdrawal: {
        actor: 'advising_student', type: 'WITHDRAW_SLOT_CHANGE_REQUEST',
    },
    propose_academic_term_creation: {
        actor: 'administrator', type: 'CREATE_ACADEMIC_TERM',
    },
    propose_course_publication_change: {
        actor: 'administrator', type: 'CHANGE_COURSE_PUBLICATION',
    },
});

const DEFAULT_MAX_ARGUMENT_BYTES = 8 * 1024;
const DEFAULT_MAX_RESULT_BYTES = 32 * 1024;

function positiveInteger(value, label) {
    if (!Number.isSafeInteger(value) || value <= 0) {
        throw new TypeError(`${label} must be a positive integer.`);
    }
}

function validContext(context) {
    const parsed = toolContextSchema.safeParse(context);
    if (!parsed.success) return null;
    if (STUDENT_ACTORS.includes(parsed.data.actor) && !parsed.data.studentId) {
        return null;
    }
    return Object.freeze(parsed.data);
}

function toProviderTool(tool) {
    return {
        type: 'function',
        function: {
            name: tool.name,
            description: tool.description,
            parameters: getToolInputJsonSchema(tool),
        },
    };
}

export function createToolRegistry(definitions = [], {
    maxArgumentBytes = DEFAULT_MAX_ARGUMENT_BYTES,
    maxResultBytes = DEFAULT_MAX_RESULT_BYTES,
} = {}) {
    positiveInteger(maxArgumentBytes, 'maxArgumentBytes');
    positiveInteger(maxResultBytes, 'maxResultBytes');
    if (!Array.isArray(definitions)) {
        throw new TypeError('Tool definitions must be an array.');
    }

    const tools = new Map();
    const providerTools = new Map();

    for (const definition of definitions) {
        const tool = defineTool(definition);
        if (tools.has(tool.name)) {
            throw new Error(`Duplicate Mochi tool: ${tool.name}`);
        }
        const proposal = Object.hasOwn(PROPOSALS, tool.name)
            ? PROPOSALS[tool.name] : null;
        if (tool.kind === 'proposal' || proposal) {
            if (!proposal || tool.kind !== 'proposal'
                || tool.allowedActors.length !== 1
                || tool.allowedActors[0] !== proposal.actor) {
                throw new Error(`Invalid proposal tool: ${tool.name}`);
            }
        }
        // Generate schemas at registration, so invalid definitions fail early.
        providerTools.set(tool.name, toProviderTool(tool));
        tools.set(tool.name, tool);
    }

    function listForActor(actor) {
        const validatedActor = actorSchema.parse(actor);
        return [...tools.values()]
            .filter(tool => isToolAllowed(tool, validatedActor))
            .map(tool => structuredClone(providerTools.get(tool.name)));
    }

    // context must come from authenticated server code, NEVER the model.
    // Each tool must additionally enforce its own record-level permissions.
    async function execute({ name, arguments: rawArguments } = {}, context, { signal } = {}) {
        const identity = validContext(context);
        if (!identity) {
            return toolFailure('FORBIDDEN', 'Valid authenticated context is required.');
        }
        const tool = tools.get(name);
        if (!tool || !isToolAllowed(tool, identity.actor)) {
            return toolFailure('FORBIDDEN', 'This tool is not available to you.');
        }
        if (signal?.aborted) {
            return toolFailure('LLM_UNAVAILABLE', 'Tool execution was cancelled.');
        }
        if (typeof rawArguments !== 'string'
            || Buffer.byteLength(rawArguments, 'utf8') > maxArgumentBytes) {
            return toolFailure('VALIDATION_ERROR', 'Invalid tool arguments.');
        }

        let args;
        try {
            const input = JSON.parse(rawArguments);
            if (input === null || typeof input !== 'object' || Array.isArray(input)) {
                return toolFailure('VALIDATION_ERROR', 'Tool arguments must be an object.');
            }
            const parsed = tool.inputSchema.safeParse(input);
            if (!parsed.success) {
                return toolFailure('VALIDATION_ERROR', 'Tool arguments failed validation.');
            }
            args = parsed.data;
        } catch {
            return toolFailure('VALIDATION_ERROR', 'Invalid tool arguments.');
        }

        try {
            // The optional third argument enables cooperative cancellation.
            const result = await tool.execute(args, identity, { signal });
            if (signal?.aborted) {
                return toolFailure('LLM_UNAVAILABLE', 'Tool execution was cancelled.');
            }
            const parsed = toolResultSchema.safeParse(result);
            if (!parsed.success) {
                return toolFailure('INTERNAL_ERROR', 'The tool returned an invalid result.');
            }
            const output = parsed.data;
            if (output.success) {
                if (tool.kind === 'read' && output.pendingAction !== null) {
                    return toolFailure('INTERNAL_ERROR', 'Unexpected action proposal.');
                }
                if (tool.kind === 'proposal') {
                    const action = output.pendingAction;
                    if (!action || action.status !== 'PENDING'
                        || action.type !== PROPOSALS[tool.name].type) {
                        return toolFailure('INTERNAL_ERROR', 'Invalid action proposal.');
                    }
                }
            }
            // Detach results from mutable domain objects and bound their size.
            const serialized = JSON.stringify(output);
            if (Buffer.byteLength(serialized, 'utf8') > maxResultBytes) {
                return toolFailure('INTERNAL_ERROR', 'The tool result is too large.');
            }
            const wire = toolResultSchema.safeParse(JSON.parse(serialized));
            if (!wire.success || (wire.data.success && !Object.hasOwn(wire.data, 'data'))) {
                return toolFailure('INTERNAL_ERROR', 'The tool returned an invalid result.');
            }
            return wire.data;
        } catch {
            // Never return raw exception text, stack traces or credentials.
            return toolFailure('INTERNAL_ERROR', 'The requested tool could not be completed.');
        }
    }

    return Object.freeze({ listForActor, execute });
}

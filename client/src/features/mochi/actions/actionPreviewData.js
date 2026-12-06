import { z } from 'zod';

export const actionTypes = {
    SUBMIT_SLOT_CHANGE_REQUEST: { role: 'ADVISING_STUDENT', confirm: 'Confirm slot-change request' },
    WITHDRAW_SLOT_CHANGE_REQUEST: { role: 'ADVISING_STUDENT', confirm: 'Confirm withdrawal' },
    CREATE_ACADEMIC_TERM: { role: 'ADMINISTRATOR', confirm: 'Confirm term creation' },
    CHANGE_COURSE_PUBLICATION: { role: 'ADMINISTRATOR', confirm: 'Confirm publication change' },
};

export const actionStatuses = ['PENDING', 'REVALIDATING', 'EXECUTING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED'];
const objectId = z.string().regex(/^[a-f\d]{24}$/i);

export const actionPreviewSchema = z.object({
    id: objectId,
    type: z.enum(Object.keys(actionTypes)),
    title: z.string().min(1).max(200),
    summary: z.string().min(1).max(2000),
    details: z.array(z.object({
        label: z.string().min(1).max(100),
        value: z.string().max(1000),
    }).strict()).max(30),
    status: z.enum(actionStatuses),
    expiresAt: z.string().datetime().regex(/T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/),
}).strict();

// Internal fixture result envelope. The production mutation response is still to be agreed.
const fixtureUpdateSchema = z.object({ conversationId: objectId, action: actionPreviewSchema }).strict();

export function previewForRole(action, role) {
    const parsed = actionPreviewSchema.safeParse(action);
    return parsed.success && actionTypes[parsed.data.type].role === role ? parsed.data : null;
}

export function boundPreviewUpdate(update, conversationId, proposal) {
    const parsed = fixtureUpdateSchema.safeParse(update);
    if (!parsed.success || parsed.data.conversationId !== conversationId) return null;
    const action = parsed.data.action;
    if (action.id !== proposal.id || action.type !== proposal.type || action.expiresAt !== proposal.expiresAt
        || action.title !== proposal.title || action.summary !== proposal.summary
        || action.details.length !== proposal.details.length) return null;
    return action.details.every(({ label, value }, i) =>
        label === proposal.details[i].label && value === proposal.details[i].value) ? action : null;
}

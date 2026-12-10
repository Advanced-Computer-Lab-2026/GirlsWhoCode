import { createHash } from 'node:crypto';
import { z } from 'zod';
import { MOCHI_ACTORS, objectIdSchema } from '../contracts.js';
import { defineTool, toolContextSchema, toolSuccess, toolFailure } from '../toolContracts.js';

export const TERM_RESOURCE = 'mochi-term-lookup';
const inputSchema = z.strictObject({
    academicYear: z.string().regex(/^\d{4}\/\d{4}$/).optional(),
    season: z.enum(['WINTER', 'SPRING', 'SUMMER']).optional(),
});
const calendarFields = ['registrationStartDate', 'registrationEndDate', 'teachingStartDate', 'teachingEndDate', 'advisingDeadline', 'wholeScheduleSwapDeadline'];
const date = value => { if (value == null) throw new TypeError('Missing term date'); return new Date(value).toISOString().slice(0, 10); };
function summary(term) {
    return { id: objectIdSchema.parse(String(term._id)), academicYear: inputSchema.shape.academicYear.unwrap().parse(term.academicYear),
        season: inputSchema.shape.season.unwrap().parse(term.season), termStartDate: date(term.termStartDate), termEndDate: date(term.termEndDate),
        ...Object.fromEntries(calendarFields.map(key => [key, term[key] == null ? null : date(term[key])])) };
}
const permission = term => createHash('sha256').update(JSON.stringify(term)).digest('hex');
export function createTermLookup({ listTerms, getTerm, now = () => new Date() } = {}) {
    const tool = defineTool({ name: 'resolve_academic_term', kind: 'read', allowedActors: [...MOCHI_ACTORS],
        description: 'Resolve an academic term by academicYear (YYYY/YYYY) and season (WINTER, SPRING, SUMMER), or omit both for the unique current active term. Use before other term-specific tools when no real termId is known. All authenticated roles may read term labels, dates and registration, teaching, advising and whole-schedule swap deadlines. Use this tool for deadline questions; null means that particular date is unavailable.', inputSchema,
        async execute(args, context, { signal } = {}) {
            const input = inputSchema.safeParse(args);
            if (!toolContextSchema.safeParse(context).success) return toolFailure('FORBIDDEN', 'Authentication required.');
            if (!input.success) return toolFailure('VALIDATION_ERROR', 'Specify a valid academic year and season.');
            const { academicYear, season } = input.data;
            if (Boolean(academicYear) !== Boolean(season)) return toolFailure('TERM_SELECTION_REQUIRED', 'Specify both the academic year and season.');
            if (academicYear && Number(academicYear.slice(5)) !== Number(academicYear.slice(0, 4)) + 1) return toolFailure('VALIDATION_ERROR', 'Use consecutive academic years.');
            try {
                if (signal?.aborted) return toolFailure('LLM_UNAVAILABLE', 'Lookup cancelled.');
                const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now());
                const matches = (await listTerms()).filter(t => academicYear ? t.academicYear === academicYear && t.season === season : date(t.termStartDate) <= today && today <= date(t.termEndDate));
                if (signal?.aborted) return toolFailure('LLM_UNAVAILABLE', 'Lookup cancelled.');
                if (matches.length !== 1) return toolFailure('TERM_SELECTION_REQUIRED', 'No unique matching academic term. Please clarify the year and season.');
                const term = summary(matches[0]);
                return toolSuccess({ term, provenance: { kind: 'protected', references: [{ resource: TERM_RESOURCE, recordId: term.id, permission: permission(term) }] } });
            } catch { return toolFailure('INTERNAL_ERROR', 'Academic term lookup failed.'); }
        } });
    // Term labels are available to all authenticated roles via the existing term API.
    // Snapshot-bound reference still prevents replay of outdated term metadata.
    async function revalidate({ ownerId, reference } = {}) {
        try {
            if (!objectIdSchema.safeParse(ownerId).success || reference?.resource !== TERM_RESOURCE || !objectIdSchema.safeParse(reference.recordId).success) return false;
            const term = await getTerm(reference.recordId);
            return !!term && permission(summary(term)) === reference.permission;
        } catch { return false; }
    }
    return { tool, revalidate };
}

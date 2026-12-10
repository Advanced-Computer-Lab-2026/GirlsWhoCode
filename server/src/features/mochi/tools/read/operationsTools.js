import { createHash } from 'node:crypto';
import { z } from 'zod';
import { User } from '../../../../models/User.js';
import { Student } from '../../../../models/Student.js';
import { Schedule } from '../../../../models/Schedule.js';
import { CourseOffering } from '../../../../models/CourseOffering.js';
import { StandardScheduleTemplate } from '../../../../models/StandardScheduleTemplate.js';
import { SwapRequest } from '../../../../models/SwapRequest.js';
import { SlotChangeRequest } from '../../../../models/SlotChangeRequest.js';
import { ExtraHoursRequest } from '../../../../models/ExtraHoursRequest.js';
import { MandatoryCourseRemovalRequest } from '../../../../models/MandatoryCourseRemovalRequest.js';
import { ExitExamRequest } from '../../../../models/ExitExamRequest.js';
import { readPendingWork } from '../../../../services/pending-work/readPendingWork.js';
import { listCourseOfferingsByTerm } from '../../../../services/courseOfferingService.js';
import { getAcademicTermById, getAcademicTerms } from '../../../../services/academicTermService.js';
import { defineTool, toolSuccess, toolFailure, termInputSchema, toolContextSchema } from '../../toolContracts.js';
import { objectIdSchema } from '../../contracts.js';
import { ReadToolError, resolveTerm } from './studentScheduleCore.js';
import { detailCard } from './detailCards.js';

const fail = (code, message) => { throw new ReadToolError(code, message); };
const validId = id => objectIdSchema.safeParse(id).success;
const idOf = value => String(value?._id ?? value);
const json = x => JSON.parse(JSON.stringify(x));
const digest = (identity, resource, data) => createHash('sha256').update(JSON.stringify({ identity, resource, data })).digest('hex');
const offeringSchema = z.strictObject({ termId: objectIdSchema.optional(),
    page: z.number().int().min(1).max(10000).default(1),
    pageSize: z.number().int().min(1).max(20).default(20) });
const pendingSchema = termInputSchema.extend({ studentId: objectIdSchema.optional(), page: z.number().int().min(1).max(10000).default(1) });
const termListingSchema = z.strictObject({ termId: objectIdSchema.optional(), activeOnly: z.boolean().optional() });
const specs = [
    ['pending', 'get_pending_work', 'coordinator', pendingSchema, 'Read pending requests for the selected term with each student’s current workflow status and blocking step. Optional verified studentId filters to that student; page through bounded student lists (20 per page).'],
    ['pending_slots', 'get_pending_slot_change_requests', 'coordinator', pendingSchema, 'Read the exact count and a bounded page (20 students, including names, university numbers and blocking steps) of pending slot-change requests. Optional verified studentId filters to one student.'],
    ['workflow', 'get_workflow_statistics', 'coordinator', termInputSchema, 'Count pending requests and workflow statuses among students with pending work for the selected term. For individual blocking reasons use get_pending_work; never treat this subset as all blocked students.'],
    ['terms', 'get_academic_terms', 'administrator', termListingSchema, 'Read academic term configuration and actual registration, teaching and advising deadlines. For the current term use activeOnly true; for one specific term use its verified termId. Omit both only to list all terms.'],
    ['offerings', 'get_course_offerings', 'administrator', offeringSchema, 'List course offerings, real offering IDs, and publication status for a selected term. Page size is at most 20; use pagination to report the displayed scope and fetch another page when needed.'],
    ['unpublished', 'get_unpublished_course_offerings', 'administrator', offeringSchema, 'List unpublished course offerings only, with accurate filtered pagination. Optional termId selects a term; otherwise use the unique active term.'],
    ['admin', 'get_admin_statistics', 'administrator', termInputSchema, 'Read term-specific offering, schedule and template counts and institution-wide student count.'],
];
const byKind = new Map(specs.map(s => [s[0], s]));
export const isOperationsResource = resource => typeof resource === 'string' &&
    /^mochi-operations:(pending|pending_slots|workflow|terms|offerings|unpublished|admin):(all|[a-f0-9]{24}):[0-9]{1,5}:[0-9]{1,2}(?::[a-f0-9]{24})?$/.test(resource);

async function loadIdentity(id) {
    const u = await User.findById(id).select('role accountStatus').lean();
    if (u?.accountStatus !== 'ACTIVE' || !['COORDINATOR', 'ADMINISTRATOR'].includes(u.role)) return null;
    return { id, actor: u.role.toLowerCase() };
}

// Dashboard has no academic-term filter. Resolve the actual request relation,
// not the submission date, and never assign a term to an exit exam.
async function filterRequests(requests, termId) {
    const ids = type => requests.filter(r => r.requestType === type).map(r => r.id);
    const scoped = [
        ['group_swap', SwapRequest, { academicTermId: termId, status: 'OPEN' }],
        ['extra_hours', ExtraHoursRequest, { academicTermId: termId, requestStatus: 'SUBMITTED', coordinatorDecision: 'PENDING' }],
        ['mandatory_course_removal', MandatoryCourseRemovalRequest, { academicTermId: termId, status: 'PENDING' }],
    ];
    const sets = new Map(await Promise.all(scoped.map(async ([type, model, filter]) => [
        type, new Set((await model.find({ _id: { $in: ids(type) }, ...filter }).select('_id').lean()).map(idOf)),
    ])));
    const slots = await SlotChangeRequest.find({ _id: { $in: ids('slot_change') }, status: 'PENDING' }).select('_id scheduleId studentId').lean();
    const schedules = await Schedule.find({ _id: { $in: slots.map(s => s.scheduleId) }, academicTermId: termId }).select('_id studentId').lean();
    const owners = new Map(schedules.map(s => [idOf(s), idOf(s.studentId)]));
    sets.set('slot_change', new Set(slots.filter(s => owners.get(idOf(s.scheduleId)) === idOf(s.studentId)).map(idOf)));
    const exams = await ExitExamRequest.find({ _id: { $in: ids('exit_exam') }, status: 'PENDING' }).select('_id').lean();
    sets.set('exit_exam', new Set(exams.map(idOf)));
    return requests.filter(r => sets.get(r.requestType)?.has(r.id));
}

async function loadPending(termId, { readPending = readPendingWork, filter = filterRequests } = {}) {
    const rows = [];
    let expected;
    for (let page = 1; page <= 5; page++) {
        const raw = await readPending({ page, pageSize: 100, requestType: "any" });
        if (expected === undefined) expected = raw.meta.total;
        if (expected !== raw.meta.total) fail('ACADEMIC_DATA_CHANGED', 'Pending work changed; retry.');
        if (expected > 500) fail('RESULT_TOO_LARGE', 'Pending dashboard is too large for a safe complete summary.');
        rows.push(...raw.data);
        if (rows.length >= expected) break;
    }
    if (rows.length !== expected || new Set(rows.map(r => r.id)).size !== expected)
        fail('ACADEMIC_DATA_CHANGED', 'Pending work changed; retry.');
    const candidates = rows.flatMap(row => row.requests.filter(r => r.isPending).map(r => ({
        id: r.id, requestType: r.requestType, status: r.status, studentId: row.id,
    })));
    const filtered = await filter(candidates, termId);
    const byStudent = new Map();
    for (const r of filtered) {
        if (!validId(r.id) || !validId(r.studentId)) fail('ACADEMIC_DATA_CHANGED', 'Invalid pending record.');
        const list = byStudent.get(r.studentId) ?? [];
        list.push({ requestId: r.id, requestType: r.requestType, status: r.status,
            scope: r.requestType === 'exit_exam' ? 'term-independent' : 'selected-term' });
        byStudent.set(r.studentId, list);
    }
    return rows.filter(r => byStudent.has(r.id)).map(r => ({
        studentId: r.id, studentNumber: r.studentNumber, fullName: r.fullName ?? null, workflowStatus: r.workflowStatus ?? null,
        blockingStep: r.blockingStep ?? null, requests: byStudent.get(r.id).sort((a,b) => a.requestId.localeCompare(b.requestId)),
    })).sort((a,b) => a.studentId.localeCompare(b.studentId));
}

async function adminCounts(termId) {
    const query = { academicTermId: termId };
    const [offerings, published, draft, ready, processed, templates, students] = await Promise.all([
        CourseOffering.countDocuments(query), CourseOffering.countDocuments({ ...query, isPublished: true }),
        Schedule.countDocuments({ ...query, state: 'DRAFT' }),
        Schedule.countDocuments({ ...query, state: 'READY_FOR_STUDENT_REVIEW' }),
        Schedule.countDocuments({ ...query, state: 'PROCESSED' }),
        StandardScheduleTemplate.countDocuments(query), Student.countDocuments({}),
    ]);
    return { offerings, published, unpublished: offerings - published,
        schedules: { draft, readyForStudentReview: ready, processed }, templates, institutionWideStudentCount: students };
}

const termView = t => ({
    id: idOf(t), academicYear: t.academicYear, season: t.season,
    ...Object.fromEntries(['registrationStartDate','registrationEndDate','termStartDate','termEndDate',
        'teachingStartDate','teachingEndDate','advisingDeadline','wholeScheduleSwapDeadline'].map(k => [k, t[k] ?? null])),
});
function countBy(values) {
    const m = new Map();
    for (const value of values) m.set(value ?? 'unknown', (m.get(value ?? 'unknown') ?? 0) + 1);
    return [...m.entries()].sort(([a],[b]) => String(a).localeCompare(String(b))).map(([status,count]) => ({status,count}));
}

export function createOperationsTools({ resolveIdentity = loadIdentity, getTerm = getAcademicTermById,
    listTerms = getAcademicTerms, listOfferings = listCourseOfferingsByTerm, pending = loadPending,
    counts = adminCounts, now = () => new Date() } = {}) {
    async function authorize(context, actor) {
        const identity = await resolveIdentity(context.id);
        if (identity?.id !== context.id || identity.actor !== actor || context.actor !== actor)
            fail('FORBIDDEN', 'Current authorized staff role required.');
        return { id: identity.id, actor: identity.actor };
    }
    async function load(kind, args) {
        if (kind === 'terms') {
            if (args.activeOnly && args.termId) fail('VALIDATION_ERROR', 'Use either the active term or a specific term, not both.');
            if (args.activeOnly || args.termId) {
                const term = await resolveTerm(args.termId, { getTerm, listTerms, now, includeDeadlines: true });
                const raw = await getTerm(term.id);
                if (!raw || idOf(raw) !== term.id) fail('ACADEMIC_DATA_CHANGED', 'The academic term changed; retry.');
                return { term, terms: [termView(raw)] };
            }
            const terms = (await listTerms()).map(termView).sort((a,b) => a.id.localeCompare(b.id));
            if (terms.some(t => !validId(t.id))) fail('ACADEMIC_DATA_CHANGED', 'Invalid term record.');
            return { terms };
        }
        const term = await resolveTerm(args.termId, { getTerm, listTerms, now, includeDeadlines: true });
        if (kind === 'offerings' || kind === 'unpublished') {
            const raw = await listOfferings(term.id, args.page, args.pageSize, kind === 'unpublished' ? { isPublished: false } : undefined);
            const offerings = raw.offerings.map(o => {
                if (idOf(o.academicTermId) !== term.id || !validId(idOf(o)) || !validId(idOf(o.courseId)) || typeof o.isPublished !== 'boolean' || (kind === 'unpublished' && o.isPublished !== false))
                    fail('ACADEMIC_DATA_CHANGED', 'Invalid offering record.');
                return { offeringId: idOf(o), courseId: idOf(o.courseId), courseCode: o.courseId.courseCode,
                    courseName: o.courseId.name, creditHours: o.courseId.creditHours, isPublished: o.isPublished };
            });
            return { term, offerings, pagination: raw.meta };
        }
        if (kind === 'admin') return { term, statistics: await counts(term.id) };
        const allRecords = await pending(term.id);
        const scopedRecords = args.studentId ? allRecords.filter(row => row.studentId === args.studentId) : allRecords;
        const records = kind === 'pending_slots' ? scopedRecords.map(row => ({ ...row, requests: row.requests.filter(q => q.requestType === 'slot_change') })).filter(row => row.requests.length) : scopedRecords;
        const requests = records.flatMap(r => r.requests);
        const scope = 'Selected-term requests plus term-independent exit exams; workflow status and blocking step are current student-level values, not historical term snapshots.';
        if (kind === 'pending' || kind === 'pending_slots') {
            const page = args.page ?? 1;
            return { term, scope, totalStudents: records.length, totalRequests: requests.length, byRequestType: countBy(requests.map(r => r.requestType)),
                selectedStudentId: args.studentId ?? null, pagination: { page, pageSize: 20, total: records.length, totalPages: Math.ceil(records.length / 20) },
                records: records.slice((page - 1) * 20, page * 20), truncated: records.length > 20, studentListDisplayedInCard: true };
        }
        return { term, scope, statistics: { studentsWithPendingWork: records.length, pendingRequests: requests.length,
            byRequestType: countBy(requests.map(r => r.requestType)), byWorkflowStatus: countBy(records.map(r => r.workflowStatus)),
            byBlockingStep: countBy(records.map(r => r.blockingStep)), termIndependentExitExams: requests.filter(r => r.requestType === 'exit_exam').length } };
    }
    function references(identity, kind, args, data) {
        const resource = 'mochi-operations:' + kind + ':' + (data.term?.id ?? 'all') + ':' + (args.page ?? 1) + ':' + (args.pageSize ?? 20) + (args.studentId ? ':' + args.studentId : '');
        // Aggregate results are scoped to the actual term (or authenticated admin for the all-term list).
        const recordIds = ['pending', 'pending_slots'].includes(kind) ? data.records.flatMap(r => r.requests.map(q => q.requestId)) :
            ['offerings', 'unpublished'].includes(kind) ? data.offerings.map(o => o.offeringId) : kind === 'terms' ? data.terms.map(t => t.id) : [];
        return [...new Set(recordIds.length ? recordIds : [data.term?.id ?? identity.id])].map(recordId => ({
            resource, recordId, permission: digest(identity, resource, { recordId, data }) }));
    }
    const tools = specs.map(([kind,name,actor,schema,description]) => defineTool({
        name, description, allowedActors: [actor], kind: 'read', inputSchema: schema,
        async execute(args, context, { signal } = {}) {
            try {
                const input = schema.safeParse(args), auth = toolContextSchema.safeParse(context);
                if (!input.success) return toolFailure('VALIDATION_ERROR', 'Invalid arguments.');
                if (!auth.success) return toolFailure('FORBIDDEN', 'Authenticated context required.');
                if (signal?.aborted) return toolFailure('LLM_UNAVAILABLE', 'Tool cancelled.');
                const identity = await authorize(auth.data, actor);
                const data = json(await load(kind, input.data));
                const refs = references(identity, kind, input.data, data);
                const latest = json(await load(kind, { ...input.data, ...(data.term && !input.data.activeOnly ? { termId: data.term.id } : {}) }));
                if (JSON.stringify(references(identity, kind, input.data, latest)) !== JSON.stringify(refs))
                    return toolFailure('ACADEMIC_DATA_CHANGED', 'Records changed; ask again.');
                await authorize(identity, actor);
                if (signal?.aborted) return toolFailure('LLM_UNAVAILABLE', 'Tool cancelled.');
                const metrics = kind === 'admin' ? [{ label: 'Published offerings', value: data.statistics.published },
                    { label: 'Unpublished offerings', value: data.statistics.unpublished },
                    { label: 'Processed schedules', value: data.statistics.schedules.processed }] :
                    kind === 'workflow' ? [{ label: 'Students with pending work', value: data.statistics.studentsWithPendingWork },
                        { label: 'Pending requests', value: data.statistics.pendingRequests }] : [];
                const navigation = kind === 'terms' ? { target: 'ADMIN_ACADEMIC_TERMS', params: {} }
                    : kind === 'pending_slots' ? { target: 'COORDINATOR_SLOT_CHANGE_REQUESTS', params: {} }
                    : ['pending','workflow'].includes(kind) ? undefined
                    : { target: 'ADMIN_COURSE_OFFERINGS', params: { termId: data.term.id } };
                if (kind === 'terms') metrics.push({ label: 'Academic terms', value: data.terms.length });
                if (['offerings','unpublished'].includes(kind)) metrics.push({ label: kind === 'unpublished' ? 'Unpublished offerings' : 'Course offerings', value: data.pagination.total });
                if (['pending','pending_slots'].includes(kind)) metrics.push({ label: 'Students with pending work', value: data.totalStudents }, { label: 'Pending requests', value: data.totalRequests });
                const breakdown = kind === 'workflow' ? data.statistics.byRequestType : data.byRequestType;
                if (Array.isArray(breakdown)) for (const row of breakdown) {
                    if (metrics.length < 12) metrics.push({ label: `Pending ${String(row.status).replaceAll('_', ' ')}`.slice(0, 100), value: row.count });
                }
                const students = ['pending','pending_slots'].includes(kind) ? { total: data.totalStudents, rows: data.records.map(row => ({
                    fullName: row.fullName ?? null, studentNumber: row.studentNumber == null ? null : String(row.studentNumber),
                    blockingStep: row.blockingStep ?? null,
                })) } : undefined;
                const termLabel = data.term ? `${data.term.academicYear} ${data.term.season}` : '';
                const scopedTitle = data.selectedStudentId ? ` — ${data.records[0]?.fullName ?? data.records[0]?.studentNumber ?? 'Selected student'}` : '';
                const title = `${kind === 'pending_slots' ? 'Pending slot-change requests' : 'Academic operations'}${termLabel ? ` — ${termLabel}` : ''}${scopedTitle}`.slice(0, 200);
                const cards = [{ type: 'statistics', title, data: { metrics, ...(students ? { students } : {}) }, ...(navigation ? { navigation } : {}) }];
                if (['offerings','unpublished'].includes(kind)) {
                    const page = detailCard('offerings', `${kind === 'unpublished' ? 'Unpublished offerings' : 'Course offerings'} — ${termLabel} (page ${data.pagination.page} of ${Math.max(1, data.pagination.totalPages)})`, data.offerings.map(row => ({
                        label: [row.courseCode, row.courseName].filter(Boolean).join(' — ') || 'Course',
                        detail: `${row.isPublished ? 'Published' : 'Unpublished'} · ${row.creditHours ?? 'Unknown'} credits`,
                    })));
                    page.data.total = data.pagination.total;
                    cards.push(page);
                }
                const output = toolSuccess({ ...data, provenance: { kind: 'protected', references: refs } }, { cards });
                if (Buffer.byteLength(JSON.stringify(output)) > 24 * 1024)
                    return toolFailure('RESULT_TOO_LARGE', 'Narrow the query or use a smaller page size.');
                return output;
            } catch (error) {
                return error instanceof ReadToolError ? toolFailure(error.code, error.message) :
                    toolFailure('INTERNAL_ERROR', 'Operational records could not be retrieved.');
            }
        },
    }));
    async function revalidatePermission({ ownerId, reference: ref, requestCache } = {}) {
        try {
            if (!validId(ownerId) || !validId(ref?.recordId) || !isOperationsResource(ref.resource) ||
                !/^[a-f0-9]{64}$/.test(ref.permission)) return false;
            const [, kind, term, page, size, studentId] = ref.resource.split(':');
            const [,,actor,schema] = byKind.get(kind);
            const args = schema.parse({ ...(term === 'all' ? {} : { termId: term }),
                ...(['offerings', 'unpublished'].includes(kind) ? { page: Number(page), pageSize: Number(size) } : {}),
                ...(['pending','pending_slots'].includes(kind) ? { page: Number(page), ...(studentId ? { studentId } : {}) } : {}) });
            // The cache belongs to one owner-scoped history operation only. Recheck
            // the active role before and after loading each distinct snapshot, then
            // compare every reference against that authorized snapshot without N+1 DB reads.
            const cacheKey = JSON.stringify(['operations-authorized-snapshot', ownerId, ref.resource]);
            const read = async () => {
                const identity = await authorize({ id: ownerId, actor }, actor);
                const data = json(await load(kind, args));
                const current = references(identity, kind, args, data);
                await authorize(identity, actor);
                return current;
            };
            if (requestCache && !requestCache.has(cacheKey)) requestCache.set(cacheKey, read());
            const current = requestCache ? await requestCache.get(cacheKey) : await read();
            return current.some(r => r.recordId === ref.recordId && r.resource === ref.resource && r.permission === ref.permission);
        } catch { return false; }
    }
    return { tools, revalidatePermission };
}
const runtime = createOperationsTools();
export const operationsTools = runtime.tools;
export const revalidateOperationsPermission = runtime.revalidatePermission;

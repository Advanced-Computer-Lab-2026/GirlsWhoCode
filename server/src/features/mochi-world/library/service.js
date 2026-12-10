import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { createLLMProvider } from '../../mochi/agent/providerFactory.js';
import { MochiWorldError } from '../service.js';
import { generate, GenerationError, KINDS, OUTPUT_FIELD } from './generator.js';
import { StudyGeneration, StudyMaterial } from './models.js';

export const LIBRARY_LIMITS = Object.freeze({
    MIN_CHARS: 200,
    MAX_CHARS: 40_000,
    MAX_MATERIALS: 100,
    GENERATIONS_PER_HOUR: 12,
    GENERATIONS_PER_DAY: 40,
    FILE_EXTENSIONS: ['.txt', '.md', '.markdown'],
    MIME_TYPES: ['text/plain', 'text/markdown', 'text/x-markdown', ''],
});
const problem = (status, code, message, details) => { throw new MochiWorldError(status, code, message, details); };

// Plain-language explanations for every way generation can fail. The short
// message is shown as a notice; the explanation tells the student what happened
// and what to do next. Provider error text is never shown.
export const FAILURE_EXPLANATIONS = Object.freeze({
    INVALID_OUTPUT: { status: 502, retryable: true, message: 'The AI answer could not be used.',
        explanation: 'The AI replied in a form we could not check against your material, even after one automatic retry. Nothing was saved and your material is unchanged. Trying again usually works; if it keeps happening, split very long notes into smaller materials.' },
    PROVIDER_FAILED: { status: 502, retryable: true, message: 'The AI answer could not be used.',
        explanation: 'The AI service returned an incomplete answer. Nothing was saved and your material is unchanged. Please try again in a moment.' },
    NOT_GROUNDED: { status: 422, retryable: false, message: 'There was not enough clear study content.',
        explanation: 'Every item must quote your material, and the AI could not find enough clear content to quote. Add fuller notes with definitions, explanations or worked examples, then try again.' },
    AI_BUSY: { status: 503, retryable: true, message: 'The AI service is busy.',
        explanation: 'The AI service is handling too many requests right now. Wait a few minutes and try again. Your material is saved.' },
    AI_UNAVAILABLE: { status: 503, retryable: true, message: 'The AI service could not be reached.',
        explanation: 'We could not reach the AI service. Your material and anything already generated still work. Try again later.' },
    AI_NOT_CONFIGURED: { status: 503, retryable: false, message: 'AI study tools are switched off.',
        explanation: 'AI study tools are not configured on this server. Your saved materials still work; ask the system administrator to enable them.' },
    RATE_LIMITED: { status: 429, retryable: true, message: 'You have reached the generation limit.',
        explanation: 'To keep the service fair, each student can generate up to 12 study aids per hour and 40 per day. Try again later; everything you generated so far is saved.' },
    GENERATION_IN_PROGRESS: { status: 409, retryable: true, message: 'Another generation is still running.',
        explanation: 'Only one study aid is generated at a time. Wait for the current one to finish, then try again.' },
});
const generationFailure = reason => {
    const f = FAILURE_EXPLANATIONS[reason];
    return problem(f.status, `MOCHI_WORLD_${reason}`, f.message, { reason, retryable: f.retryable, explanation: f.explanation });
};
const oid = value => new mongoose.Types.ObjectId(String(value));

export function createLibraryStore() {
    return {
        count: studentId => StudyMaterial.countDocuments({ studentId: oid(studentId) }),
        async create(doc) { return (await StudyMaterial.create(doc)).toObject(); },
        list: studentId => StudyMaterial.find({ studentId: oid(studentId) })
            .select('title courseOfferingId courseCode source outputs.summary.generatedAt outputs.flashcards.generatedAt outputs.questions.generatedAt createdAt updatedAt')
            .sort({ updatedAt: -1 }).limit(LIBRARY_LIMITS.MAX_MATERIALS).lean(),
        get: (studentId, id) => StudyMaterial.findOne({ _id: oid(id), studentId: oid(studentId) }).lean(),
        update: (studentId, id, set) => StudyMaterial.findOneAndUpdate({ _id: oid(id), studentId: oid(studentId) },
            { $set: set }, { new: true, runValidators: true }).lean(),
        async remove(studentId, id) {
            const deleted = (await StudyMaterial.deleteOne({ _id: oid(id), studentId: oid(studentId) })).deletedCount === 1;
            if (deleted) await StudyGeneration.deleteMany({ studentId: oid(studentId), materialId: oid(id) });
            return deleted;
        },
        countGenerationsSince: (studentId, since) =>
            StudyGeneration.countDocuments({ studentId: oid(studentId), createdAt: { $gte: since } }),
        async logGeneration(doc) { return (await StudyGeneration.create(doc)).toObject(); },
        setGenerationStatus: (id, status, failureCode = null) => StudyGeneration.updateOne({ _id: id }, { $set: { status, failureCode } }),
    };
}

// Normalise and validate untrusted uploaded or pasted text.
export function validateMaterialText({ text, sourceType, fileName, mimeType }) {
    if (sourceType === 'FILE') {
        const name = String(fileName ?? '');
        const ext = name.slice(name.lastIndexOf('.')).toLowerCase();
        if (!name || name.length > 120 || !LIBRARY_LIMITS.FILE_EXTENSIONS.includes(ext)) {
            problem(415, 'MOCHI_WORLD_UNSUPPORTED_FILE', 'Upload a .txt or .md file, or paste your notes instead.');
        }
        if (!LIBRARY_LIMITS.MIME_TYPES.includes(String(mimeType ?? ''))) {
            problem(415, 'MOCHI_WORLD_UNSUPPORTED_FILE', 'Upload a .txt or .md file, or paste your notes instead.');
        }
    }
    if (typeof text !== 'string' || text.includes('\u0000') || /[�]{3,}/.test(text)) {
        problem(415, 'MOCHI_WORLD_UNSUPPORTED_FILE', 'This file does not look like plain text.');
    }
    const clean = text.replace(/\r\n?/g, '\n').replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
    if (clean.length < LIBRARY_LIMITS.MIN_CHARS) {
        problem(400, 'MOCHI_WORLD_MATERIAL_TOO_SHORT', `Add at least ${LIBRARY_LIMITS.MIN_CHARS} characters of study material.`);
    }
    if (clean.length > LIBRARY_LIMITS.MAX_CHARS) {
        problem(413, 'MOCHI_WORLD_MATERIAL_TOO_LONG', `Study material can be at most ${LIBRARY_LIMITS.MAX_CHARS.toLocaleString('en')} characters.`);
    }
    return clean;
}

const presentSummary = row => ({
    id: String(row._id), title: row.title, courseOfferingId: row.courseOfferingId ? String(row.courseOfferingId) : null,
    courseCode: row.courseCode, source: { type: row.source.type, fileName: row.source.fileName, charCount: row.source.charCount },
    generated: Object.fromEntries(KINDS.map(k => [k, Boolean(row.outputs?.[OUTPUT_FIELD[k]])])),
    createdAt: row.createdAt, updatedAt: row.updatedAt,
});
const presentFull = row => ({ ...presentSummary(row), sourceText: row.sourceText,
    outputs: { summary: row.outputs?.summary ?? null, flashcards: row.outputs?.flashcards ?? null, questions: row.outputs?.questions ?? null } });

export function createLibraryService({
    store = createLibraryStore(),
    academic,
    providerFactory = () => createLLMProvider(),
    clock = () => new Date(),
    // Called after a material is deleted (the community library withdraws its contribution).
    onMaterialDeleted = async () => {},
} = {}) {
    const inFlight = new Set();

    async function runGeneration(identity, { kind, text, subject, materialId, source, signal }) {
        if (!KINDS.includes(kind)) problem(400, 'MOCHI_WORLD_INVALID', 'Choose summary, flashcards or questions.');
        const llm = provider();
        if (inFlight.has(identity.studentId)) generationFailure('GENERATION_IN_PROGRESS');
        const now = clock().getTime();
        const [hour, day] = await Promise.all([
            store.countGenerationsSince(identity.studentId, new Date(now - 3_600_000)),
            store.countGenerationsSince(identity.studentId, new Date(now - 86_400_000)),
        ]);
        if (hour >= LIBRARY_LIMITS.GENERATIONS_PER_HOUR || day >= LIBRARY_LIMITS.GENERATIONS_PER_DAY) generationFailure('RATE_LIMITED');
        inFlight.add(identity.studentId);
        const log = await store.logGeneration({ studentId: identity.studentId, materialId, kind, status: 'STARTED', source });
        try {
            const output = await generate(llm, kind, { text, subject, signal });
            await store.setGenerationStatus(log._id, 'SUCCEEDED');
            return output;
        } catch (error) {
            const reason = error instanceof GenerationError ? error.code
                : (error?.code === 'RATE_LIMITED' || error?.status === 429) ? 'AI_BUSY' : 'AI_UNAVAILABLE';
            await store.setGenerationStatus(log._id, reason === 'NOT_GROUNDED' ? 'NOT_GROUNDED' : 'FAILED', reason).catch(() => {});
            return generationFailure(FAILURE_EXPLANATIONS[reason] ? reason : 'AI_UNAVAILABLE');
        } finally {
            inFlight.delete(identity.studentId);
        }
    }

    function provider() {
        try {
            return providerFactory();
        } catch {
            return generationFailure('AI_NOT_CONFIGURED');
        }
    }

    return {
        limits: LIBRARY_LIMITS,
        async list(identity) { return (await store.list(identity.studentId)).map(presentSummary); },

        async get(identity, id) {
            const row = await store.get(identity.studentId, id);
            if (!row) problem(404, 'MOCHI_WORLD_NOT_FOUND', 'That study material was not found.');
            return presentFull(row);
        },

        async create(identity, input) {
            const text = validateMaterialText(input);
            if (await store.count(identity.studentId) >= LIBRARY_LIMITS.MAX_MATERIALS) {
                problem(409, 'MOCHI_WORLD_LIBRARY_FULL', `You can keep up to ${LIBRARY_LIMITS.MAX_MATERIALS} study materials. Delete some to add more.`);
            }
            let course = { courseOfferingId: null, courseCode: null };
            if (input.courseOfferingId) {
                const { courses } = await academic.registeredCourses(identity, clock());
                const match = courses.find(c => c.courseOfferingId === input.courseOfferingId);
                if (!match) problem(422, 'MOCHI_WORLD_COURSE_NOT_REGISTERED', 'Choose one of your registered courses for the current term.');
                course = { courseOfferingId: match.courseOfferingId, courseCode: match.code, courseName: match.name };
            }
            const row = await store.create({
                studentId: identity.studentId, title: input.title, courseOfferingId: course.courseOfferingId,
                courseCode: course.courseCode, sourceText: text,
                source: { type: input.sourceType, fileName: input.sourceType === 'FILE' ? input.fileName : null,
                    charCount: text.length, sha256: createHash('sha256').update(text).digest('hex') },
                outputs: { summary: null, flashcards: null, questions: null },
            });
            return presentFull(row);
        },

        async rename(identity, id, title) {
            const row = await store.update(identity.studentId, id, { title });
            if (!row) problem(404, 'MOCHI_WORLD_NOT_FOUND', 'That study material was not found.');
            return presentSummary(row);
        },

        async remove(identity, id) {
            if (!await store.remove(identity.studentId, id)) problem(404, 'MOCHI_WORLD_NOT_FOUND', 'That study material was not found.');
            await onMaterialDeleted(identity.studentId, id);
            return { deleted: true };
        },

        // Shared by the private and community libraries: validation, rate limits,
        // one-at-a-time lock, grounded generation and failure recording.
        runGeneration,

        async generate(identity, id, kind, { signal } = {}) {
            if (!KINDS.includes(kind)) problem(400, 'MOCHI_WORLD_INVALID', 'Choose summary, flashcards or questions.');
            const row = await store.get(identity.studentId, id);
            if (!row) problem(404, 'MOCHI_WORLD_NOT_FOUND', 'That study material was not found.');
            const output = await runGeneration(identity, { kind, text: row.sourceText, subject: row.courseCode ?? null,
                materialId: row._id, source: 'PRIVATE', signal });
            const saved = await store.update(identity.studentId, id, { [`outputs.${OUTPUT_FIELD[kind]}`]: output });
            if (!saved) problem(404, 'MOCHI_WORLD_NOT_FOUND', 'That study material was deleted.');
            return presentFull(saved);
        },
    };
}

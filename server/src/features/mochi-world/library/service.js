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
const problem = (status, code, message) => { throw new MochiWorldError(status, code, message); };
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
        setGenerationStatus: (id, status) => StudyGeneration.updateOne({ _id: id }, { $set: { status } }),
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
} = {}) {
    const inFlight = new Set();

    function provider() {
        try {
            return providerFactory();
        } catch {
            return problem(503, 'MOCHI_WORLD_AI_NOT_CONFIGURED', 'AI study tools are not available right now. Your saved materials still work.');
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
            return { deleted: true };
        },

        async generate(identity, id, kind, { signal } = {}) {
            if (!KINDS.includes(kind)) problem(400, 'MOCHI_WORLD_INVALID', 'Choose summary, flashcards or questions.');
            const row = await store.get(identity.studentId, id);
            if (!row) problem(404, 'MOCHI_WORLD_NOT_FOUND', 'That study material was not found.');
            const llm = provider();
            if (inFlight.has(identity.studentId)) {
                problem(409, 'MOCHI_WORLD_GENERATION_IN_PROGRESS', 'Another generation is still running. Please wait for it to finish.');
            }
            const now = clock().getTime();
            const [hour, day] = await Promise.all([
                store.countGenerationsSince(identity.studentId, new Date(now - 3_600_000)),
                store.countGenerationsSince(identity.studentId, new Date(now - 86_400_000)),
            ]);
            if (hour >= LIBRARY_LIMITS.GENERATIONS_PER_HOUR || day >= LIBRARY_LIMITS.GENERATIONS_PER_DAY) {
                problem(429, 'MOCHI_WORLD_RATE_LIMITED', 'You have generated a lot recently. Please try again later.');
            }
            inFlight.add(identity.studentId);
            const log = await store.logGeneration({ studentId: identity.studentId, materialId: row._id, kind, status: 'STARTED' });
            try {
                const subject = row.courseCode ? `${row.courseCode}` : null;
                const output = await generate(llm, kind, { text: row.sourceText, subject, signal });
                const saved = await store.update(identity.studentId, id, { [`outputs.${OUTPUT_FIELD[kind]}`]: output });
                await store.setGenerationStatus(log._id, 'SUCCEEDED');
                if (!saved) problem(404, 'MOCHI_WORLD_NOT_FOUND', 'That study material was deleted.');
                return presentFull(saved);
            } catch (error) {
                await store.setGenerationStatus(log._id, error?.code === 'NOT_GROUNDED' ? 'NOT_GROUNDED' : 'FAILED').catch(() => {});
                if (error instanceof MochiWorldError) throw error;
                if (error instanceof GenerationError) {
                    problem(error.code === 'NOT_GROUNDED' ? 422 : 502, `MOCHI_WORLD_${error.code}`, error.message);
                }
                if (error?.code === 'RATE_LIMITED' || error?.status === 429) {
                    problem(503, 'MOCHI_WORLD_AI_BUSY', 'The AI service is busy. Please try again in a few minutes.');
                }
                return problem(503, 'MOCHI_WORLD_AI_UNAVAILABLE', 'The AI service is unavailable right now. Your material is saved; try again later.');
            } finally {
                inFlight.delete(identity.studentId);
            }
        },
    };
}

import mongoose from 'mongoose';
import { Course } from '../../../models/Course.js';
import { MochiWorldError } from '../service.js';
import { KINDS, OUTPUT_FIELD } from './generator.js';
import {
    CommunityBookmark, CommunityOutput, CommunityReport, CommunityResource, CommunityVote,
} from './communityModels.js';
import { StudyMaterial } from './models.js';

export const COMMUNITY_LIMITS = Object.freeze({
    PAGE_SIZE: 20,
    MAX_ACTIVE_CONTRIBUTIONS: 50,
    REPORTS_PER_DAY: 20,
    SEARCH_MAX: 80,
    OLDEST_YEAR: 2000,
});

const problem = (status, code, message, details) => { throw new MochiWorldError(status, code, message, details); };
const oid = value => new mongoose.Types.ObjectId(String(value));
const notFound = () => problem(404, 'MOCHI_WORLD_RESOURCE_NOT_FOUND', 'That shared resource was not found or is no longer available.');
const isDuplicate = error => error?.code === 11000;
const escapeRegex = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The academic year the material is from: "YYYY/YYYY+1", not in the future.
export function validateAcademicYear(value, now = new Date()) {
    const match = /^(\d{4})\/(\d{4})$/.exec(String(value ?? ''));
    const start = match ? Number(match[1]) : NaN;
    if (!match || Number(match[2]) !== start + 1 || start < COMMUNITY_LIMITS.OLDEST_YEAR || start > now.getUTCFullYear()) {
        problem(400, 'MOCHI_WORLD_INVALID_ACADEMIC_YEAR', 'Choose the academic year the material is from, for example 2024/2025.');
    }
    return value;
}

export function createCatalogue() {
    return {
        list: () => Course.find({}).select('courseCode name').sort({ courseCode: 1 }).limit(3000).lean(),
        get: id => (mongoose.isObjectIdOrHexString(id) ? Course.findById(id).select('courseCode name').lean() : null),
    };
}

// What any student may see about a resource. The contributor's identity is
// never exposed; "mine" only tells contributors which resources are theirs.
function present(row, viewerId, { bookmarked = false, voted = false } = {}) {
    const mine = String(row.contributorId) === String(viewerId);
    return {
        id: String(row._id),
        origin: 'STUDENT_CONTRIBUTION',
        title: row.title,
        description: row.description,
        course: { id: String(row.courseId), code: row.courseCode, name: row.courseName },
        academicYear: row.academicYear,
        season: row.season,
        materialType: row.materialType,
        charCount: row.charCount,
        helpfulCount: row.helpfulCount,
        publishedAt: row.publishedAt,
        updatedAt: row.updatedAt,
        mine,
        bookmarked,
        voted,
        // Contributors see moderation state of their own resources.
        ...(mine ? { status: row.status, permissionBasis: row.permission.basis, materialId: String(row.materialId),
            moderationNote: row.status === 'HIDDEN' || row.status === 'REMOVED' ? (row.moderation?.note || null) : null } : {}),
    };
}

export function createCommunityService({ library, catalogue = createCatalogue(), clock = () => new Date() } = {}) {
    // A resource the viewer may open: published, or their own and still live.
    async function visible(identity, id) {
        if (!mongoose.isObjectIdOrHexString(id)) notFound();
        const row = await CommunityResource.findById(id).lean();
        if (!row) notFound();
        const mine = String(row.contributorId) === String(identity.studentId);
        if (row.status === 'PUBLISHED' || (mine && row.status === 'HIDDEN')) return row;
        return notFound();
    }
    async function published(identity, id, { allowOwn = true } = {}) {
        const row = await visible(identity, id);
        if (row.status !== 'PUBLISHED') problem(409, 'MOCHI_WORLD_RESOURCE_HIDDEN', 'This resource is hidden while moderators review it.');
        if (!allowOwn && String(row.contributorId) === String(identity.studentId)) {
            problem(409, 'MOCHI_WORLD_OWN_RESOURCE', 'You cannot do this for your own resource.');
        }
        return row;
    }
    async function sourceText(row) {
        const material = await StudyMaterial.findOne({ _id: row.materialId, studentId: row.contributorId }).select('sourceText').lean();
        return material?.sourceText ?? null;
    }
    async function flags(identity, rows) {
        if (rows.length === 0) return { votes: new Set(), marks: new Set() };
        const ids = rows.map(r => r._id);
        const me = oid(identity.studentId);
        const [votes, marks] = await Promise.all([
            CommunityVote.find({ studentId: me, resourceId: { $in: ids } }).select('resourceId').lean(),
            CommunityBookmark.find({ studentId: me, resourceId: { $in: ids } }).select('resourceId').lean(),
        ]);
        return { votes: new Set(votes.map(v => String(v.resourceId))), marks: new Set(marks.map(b => String(b.resourceId))) };
    }
    const presentAll = async (identity, rows) => {
        const { votes, marks } = await flags(identity, rows);
        return rows.map(row => present(row, identity.studentId, { voted: votes.has(String(row._id)), bookmarked: marks.has(String(row._id)) }));
    };
    async function course(courseId) {
        const row = await catalogue.get(courseId);
        if (!row) problem(422, 'MOCHI_WORLD_COURSE_NOT_FOUND', 'Choose a course from the GUC catalogue.');
        return { courseId: oid(row._id), courseCode: row.courseCode, courseName: row.name };
    }
    // Removes everything other students attached to a resource that left.
    async function detach(resourceId, resolution) {
        await Promise.all([
            CommunityVote.deleteMany({ resourceId }),
            CommunityBookmark.deleteMany({ resourceId }),
            CommunityOutput.deleteMany({ resourceId }),
            CommunityReport.updateMany({ resourceId, status: 'OPEN' }, { $set: { status: 'RESOLVED', resolution, resolvedAt: clock() } }),
        ]);
    }

    return {
        limits: COMMUNITY_LIMITS,

        async courses() {
            return (await catalogue.list()).map(c => ({ id: String(c._id), code: c.courseCode, name: c.name }));
        },

        async browse(identity, query = {}) {
            const filter = { status: 'PUBLISHED' };
            if (query.courseId) filter.courseId = oid(query.courseId);
            if (query.materialType) filter.materialType = query.materialType;
            if (query.academicYear) filter.academicYear = query.academicYear;
            if (query.season) filter.season = query.season;
            const q = String(query.q ?? '').trim().slice(0, COMMUNITY_LIMITS.SEARCH_MAX);
            if (q) filter.title = { $regex: escapeRegex(q), $options: 'i' };
            const page = Math.max(1, Number(query.page) || 1);
            const sort = query.sort === 'recent' ? { publishedAt: -1, _id: -1 } : { helpfulCount: -1, publishedAt: -1, _id: -1 };
            const [rows, total] = await Promise.all([
                CommunityResource.find(filter).sort(sort).skip((page - 1) * COMMUNITY_LIMITS.PAGE_SIZE).limit(COMMUNITY_LIMITS.PAGE_SIZE).lean(),
                CommunityResource.countDocuments(filter),
            ]);
            return { items: await presentAll(identity, rows), page, pageSize: COMMUNITY_LIMITS.PAGE_SIZE, total };
        },

        async mine(identity) {
            const rows = await CommunityResource.find({ contributorId: oid(identity.studentId), status: { $in: ['PUBLISHED', 'HIDDEN', 'REMOVED'] } })
                .sort({ createdAt: -1 }).limit(COMMUNITY_LIMITS.MAX_ACTIVE_CONTRIBUTIONS * 2).lean();
            return presentAll(identity, rows);
        },

        async bookmarks(identity) {
            const marks = await CommunityBookmark.find({ studentId: oid(identity.studentId) }).sort({ createdAt: -1 }).limit(200).lean();
            const rows = await CommunityResource.find({ _id: { $in: marks.map(m => m.resourceId) }, status: 'PUBLISHED' }).lean();
            const order = new Map(marks.map((m, i) => [String(m.resourceId), i]));
            return presentAll(identity, rows.sort((a, b) => order.get(String(a._id)) - order.get(String(b._id))));
        },

        async get(identity, id) {
            const row = await visible(identity, id);
            const [text, mine] = await Promise.all([
                sourceText(row),
                CommunityOutput.findOne({ studentId: oid(identity.studentId), resourceId: row._id }).lean(),
            ]);
            if (text === null) notFound();
            const [item] = await presentAll(identity, [row]);
            return { ...item, text, outputs: { summary: mine?.outputs?.summary ?? null, flashcards: mine?.outputs?.flashcards ?? null,
                questions: mine?.outputs?.questions ?? null } };
        },

        async contribute(identity, input) {
            const material = await StudyMaterial.findOne({ _id: oid(input.materialId), studentId: oid(identity.studentId) })
                .select('charCount source').lean();
            if (!material) problem(404, 'MOCHI_WORLD_NOT_FOUND', 'Choose one of your own study materials to share.');
            if (await CommunityResource.exists({ materialId: material._id, status: 'REMOVED' })) {
                problem(409, 'MOCHI_WORLD_REMOVED_BY_MODERATORS', 'Moderators removed this material from the community library, so it cannot be shared again.');
            }
            const active = await CommunityResource.countDocuments({ contributorId: oid(identity.studentId), active: true });
            if (active >= COMMUNITY_LIMITS.MAX_ACTIVE_CONTRIBUTIONS) {
                problem(409, 'MOCHI_WORLD_CONTRIBUTION_LIMIT', `You can share up to ${COMMUNITY_LIMITS.MAX_ACTIVE_CONTRIBUTIONS} resources at a time.`);
            }
            const now = clock();
            try {
                const row = await CommunityResource.create({
                    contributorId: oid(identity.studentId), materialId: material._id, ...(await course(input.courseId)),
                    academicYear: validateAcademicYear(input.academicYear, now), season: input.season, materialType: input.materialType,
                    title: input.title, description: input.description ?? '', charCount: material.source.charCount,
                    permission: { basis: input.permissionBasis, confirmedAt: now }, status: 'PUBLISHED', active: true, publishedAt: now,
                });
                return present(row.toObject(), identity.studentId);
            } catch (error) {
                if (isDuplicate(error)) problem(409, 'MOCHI_WORLD_ALREADY_SHARED', 'This material is already shared. Edit or withdraw the existing resource instead.');
                throw error;
            }
        },

        async update(identity, id, patch) {
            const set = { ...patch };
            if (patch.courseId) Object.assign(set, await course(patch.courseId));
            if (patch.academicYear) validateAcademicYear(patch.academicYear, clock());
            const row = await CommunityResource.findOneAndUpdate(
                { _id: oid(id), contributorId: oid(identity.studentId), status: { $in: ['PUBLISHED', 'HIDDEN'] } },
                { $set: set }, { new: true, runValidators: true }).lean();
            if (!row) notFound();
            return present(row, identity.studentId);
        },

        async withdraw(identity, id) {
            if (!mongoose.isObjectIdOrHexString(id)) notFound();
            const row = await CommunityResource.findOneAndUpdate(
                { _id: oid(id), contributorId: oid(identity.studentId), status: { $in: ['PUBLISHED', 'HIDDEN'] } },
                { $set: { status: 'WITHDRAWN', active: false, helpfulCount: 0, openReports: 0 } }, { new: true }).lean();
            if (!row) notFound();
            await detach(row._id, 'WITHDRAWN');
            return { withdrawn: true };
        },

        // Library hook: deleting a private material withdraws its contribution.
        async materialDeleted(studentId, materialId) {
            const row = await CommunityResource.findOneAndUpdate(
                { materialId: oid(materialId), contributorId: oid(studentId), active: true },
                { $set: { status: 'WITHDRAWN', active: false, helpfulCount: 0, openReports: 0 } }, { new: true }).lean();
            if (row) await detach(row._id, 'WITHDRAWN');
        },

        async vote(identity, id, helpful) {
            const row = await published(identity, id, { allowOwn: false });
            const key = { resourceId: row._id, studentId: oid(identity.studentId) };
            if (helpful) {
                try {
                    await CommunityVote.create(key);
                    await CommunityResource.updateOne({ _id: row._id, status: 'PUBLISHED' }, { $inc: { helpfulCount: 1 } });
                } catch (error) {
                    if (!isDuplicate(error)) throw error; // Already voted: idempotent.
                }
            } else if ((await CommunityVote.deleteOne(key)).deletedCount === 1) {
                await CommunityResource.updateOne({ _id: row._id, helpfulCount: { $gt: 0 } }, { $inc: { helpfulCount: -1 } });
            }
            return this.get(identity, id);
        },

        async bookmark(identity, id, bookmarked) {
            const row = await visible(identity, id);
            const key = { resourceId: row._id, studentId: oid(identity.studentId) };
            if (bookmarked) {
                try { await CommunityBookmark.create(key); } catch (error) { if (!isDuplicate(error)) throw error; }
            } else {
                await CommunityBookmark.deleteOne(key);
            }
            return { bookmarked };
        },

        async report(identity, id, { reason, note = '' }) {
            const row = await published(identity, id, { allowOwn: false });
            const today = await CommunityReport.countDocuments({ reporterId: oid(identity.studentId), createdAt: { $gte: new Date(clock().getTime() - 86_400_000) } });
            if (today >= COMMUNITY_LIMITS.REPORTS_PER_DAY) problem(429, 'MOCHI_WORLD_REPORT_LIMIT', 'You have sent many reports today. Please try again tomorrow.');
            try {
                await CommunityReport.create({ resourceId: row._id, reporterId: oid(identity.studentId), reason, note });
            } catch (error) {
                if (isDuplicate(error)) problem(409, 'MOCHI_WORLD_ALREADY_REPORTED', 'You have already reported this resource. Moderators will review it.');
                throw error;
            }
            await CommunityResource.updateOne({ _id: row._id }, { $inc: { openReports: 1 } });
            return { reported: true };
        },

        // Private AI study aids from a shared resource. The resource itself is
        // never changed; the aids are stored for this student only.
        async generate(identity, id, kind, { signal } = {}) {
            if (!KINDS.includes(kind)) problem(400, 'MOCHI_WORLD_INVALID', 'Choose summary, flashcards or questions.');
            const row = await published(identity, id);
            const text = await sourceText(row);
            if (text === null) notFound();
            const output = await library.runGeneration(identity, { kind, text, subject: row.courseCode, materialId: row._id, source: 'COMMUNITY', signal });
            const still = await CommunityResource.exists({ _id: row._id, status: 'PUBLISHED' });
            if (!still) notFound();
            await CommunityOutput.updateOne({ studentId: oid(identity.studentId), resourceId: row._id },
                { $set: { [`outputs.${OUTPUT_FIELD[kind]}`]: output } }, { upsert: true });
            return this.get(identity, id);
        },
    };
}

// ---- Moderation (coordinators) ----
const presentForModeration = (row, reports = []) => ({
    id: String(row._id),
    title: row.title,
    description: row.description,
    course: { id: String(row.courseId), code: row.courseCode, name: row.courseName },
    academicYear: row.academicYear,
    season: row.season,
    materialType: row.materialType,
    status: row.status,
    permissionBasis: row.permission.basis,
    helpfulCount: row.helpfulCount,
    openReports: row.openReports,
    publishedAt: row.publishedAt,
    moderation: row.moderation ? { action: row.moderation.action, at: row.moderation.at, note: row.moderation.note } : null,
    // Reporters are not identified to moderators: the reason and note are enough.
    reports: reports.map(r => ({ id: String(r._id), reason: r.reason, note: r.note, status: r.status, createdAt: r.createdAt })),
});

export function createCommunityModeration({ clock = () => new Date() } = {}) {
    const TRANSITIONS = {
        HIDE: { from: ['PUBLISHED'], to: 'HIDDEN' },
        RESTORE: { from: ['HIDDEN'], to: 'PUBLISHED' },
        REMOVE: { from: ['PUBLISHED', 'HIDDEN'], to: 'REMOVED' },
        DISMISS: { from: ['PUBLISHED', 'HIDDEN'], to: null },
    };
    return {
        async queue({ view = 'REPORTED' } = {}) {
            const filter = view === 'HIDDEN' ? { status: 'HIDDEN' }
                : view === 'REMOVED' ? { status: 'REMOVED' }
                    : { status: { $in: ['PUBLISHED', 'HIDDEN'] }, openReports: { $gt: 0 } };
            const rows = await CommunityResource.find(filter).sort({ openReports: -1, updatedAt: -1 }).limit(100).lean();
            return rows.map(row => presentForModeration(row));
        },

        async get(id) {
            if (!mongoose.isObjectIdOrHexString(id)) notFound();
            const row = await CommunityResource.findById(id).lean();
            if (!row || row.status === 'WITHDRAWN') notFound();
            const [reports, material] = await Promise.all([
                CommunityReport.find({ resourceId: row._id }).sort({ createdAt: -1 }).limit(50).lean(),
                row.status === 'REMOVED' ? null : StudyMaterial.findOne({ _id: row.materialId, studentId: row.contributorId }).select('sourceText').lean(),
            ]);
            return { ...presentForModeration(row, reports), text: material?.sourceText ?? null };
        },

        async act(staff, id, { action, note = '' }) {
            const rule = TRANSITIONS[action];
            if (!rule || !mongoose.isObjectIdOrHexString(id)) notFound();
            const now = clock();
            const moderation = { action, at: now, by: oid(staff.id), note };
            const set = rule.to
                ? { status: rule.to, active: rule.to !== 'REMOVED', openReports: 0, moderation, ...(rule.to === 'REMOVED' ? { helpfulCount: 0 } : {}) }
                : { openReports: 0, moderation };
            const row = await CommunityResource.findOneAndUpdate({ _id: oid(id), status: { $in: rule.from } }, { $set: set }, { new: true }).lean();
            if (!row) problem(409, 'MOCHI_WORLD_MODERATION_CONFLICT', 'This resource has changed. Refresh and try again.');
            await CommunityReport.updateMany({ resourceId: row._id, status: 'OPEN' }, { $set: { status: 'RESOLVED', resolution: action, resolvedAt: now } });
            if (rule.to === 'REMOVED') {
                await Promise.all([
                    CommunityVote.deleteMany({ resourceId: row._id }),
                    CommunityBookmark.deleteMany({ resourceId: row._id }),
                    CommunityOutput.deleteMany({ resourceId: row._id }),
                ]);
            }
            return this.get(id);
        },
    };
}

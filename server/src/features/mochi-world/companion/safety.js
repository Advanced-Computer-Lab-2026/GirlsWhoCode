import { MochiWorldError } from '../service.js';
import { createCompanionStore } from './store.js';

const problem = (status, code, message) => { throw new MochiWorldError(status, code, message); };
export const REPORT_REASONS = Object.freeze(['HARASSMENT', 'SPAM', 'INAPPROPRIATE_NAME', 'DISRUPTIVE', 'OTHER']);
const MAX_REPORTS_PER_DAY = 10;

// Blocks and reports. Targets are resolved server-side from an opaque cafe
// participant id, so students never learn each other's identifiers.
export function createSafetyService({ store = createCompanionStore(), clock = () => new Date(), onBlocksChanged = () => {} } = {}) {
    return {
        async block(blockerStudentId, target) {
            if (String(target.studentId) === String(blockerStudentId)) problem(400, 'MOCHI_WORLD_INVALID', 'You cannot block yourself.');
            await store.blocks.add(blockerStudentId, target.studentId, target.name);
            onBlocksChanged(String(blockerStudentId), String(target.studentId));
            return { blocked: true };
        },
        async unblock(blockerStudentId, blockId) {
            const list = await store.blocks.list(blockerStudentId);
            const row = list.find(b => String(b._id) === String(blockId));
            if (!row || !await store.blocks.remove(blockerStudentId, blockId)) {
                problem(404, 'MOCHI_WORLD_NOT_FOUND', 'That block was not found.');
            }
            onBlocksChanged(String(blockerStudentId), String(row.blockedStudentId));
            return { unblocked: true };
        },
        async list(blockerStudentId) {
            return (await store.blocks.list(blockerStudentId))
                .map(b => ({ id: String(b._id), name: b.blockedName, createdAt: b.createdAt }));
        },
        related: studentId => store.blocks.related(studentId),
        async report(reporterStudentId, target, { reason, details = '', tableId = null }) {
            if (String(target.studentId) === String(reporterStudentId)) problem(400, 'MOCHI_WORLD_INVALID', 'You cannot report yourself.');
            if (!REPORT_REASONS.includes(reason)) problem(400, 'MOCHI_WORLD_INVALID', 'Choose a report reason.');
            const since = new Date(clock().getTime() - 86_400_000);
            if (await store.reports.countSince(reporterStudentId, since) >= MAX_REPORTS_PER_DAY) {
                problem(429, 'MOCHI_WORLD_RATE_LIMITED', 'You have sent many reports today. Please try again tomorrow.');
            }
            await store.reports.create({ reporterStudentId, reportedStudentId: target.studentId, reason,
                details: String(details).slice(0, 500), context: { tableId } });
            return { reported: true };
        },
    };
}

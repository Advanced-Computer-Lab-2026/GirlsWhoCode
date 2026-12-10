import mongoose from 'mongoose';

const { Schema } = mongoose;
const placementSchema = new Schema({
    placementId: { type: String, required: true, match: /^[a-f0-9]{16}$/ },
    itemId: { type: String, required: true, match: /^[a-z0-9-]{1,40}$/ },
    x: { type: Number, required: true, min: 0, max: 39 },
    y: { type: Number, required: true, min: 0, max: 39 },
    rotation: { type: Number, enum: [0, 90], default: 0 },
}, { _id: false });

// One persistent room per student (unique studentId). Every write is a
// compare-and-set on `version`, so concurrent devices cannot interleave.
const roomSchema = new Schema({
    studentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true, immutable: true },
    layoutId: { type: String, required: true },
    items: { type: [placementSchema], default: [] },
    version: { type: Number, required: true, default: 0 },
}, { timestamps: true, strict: 'throw' });
roomSchema.index({ studentId: 1 }, { unique: true });

export const StudentRoom = mongoose.models.MochiWorldStudentRoom
    ?? mongoose.model('MochiWorldStudentRoom', roomSchema, 'mochi_world_student_rooms');

const oid = value => new mongoose.Types.ObjectId(String(value));

export function createRoomStore() {
    let indexes = null;
    const ensureIndexes = () => (indexes ??= StudentRoom.createIndexes());
    return {
        async getOrCreate(studentId, layoutId) {
            await ensureIndexes();
            try {
                return await StudentRoom.findOneAndUpdate({ studentId: oid(studentId) },
                    { $setOnInsert: { layoutId, items: [], version: 0 } }, { new: true, upsert: true }).lean();
            } catch (error) {
                if (error?.code !== 11000) throw error;
                return StudentRoom.findOne({ studentId: oid(studentId) }).lean();
            }
        },
        // Returns the updated room, or null when `version` is stale.
        replaceItems: (studentId, version, items) => StudentRoom.findOneAndUpdate(
            { studentId: oid(studentId), version },
            { $set: { items }, $inc: { version: 1 } }, { new: true, runValidators: true }).lean(),
    };
}

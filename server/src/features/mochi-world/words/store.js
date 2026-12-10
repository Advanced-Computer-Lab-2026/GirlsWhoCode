import mongoose from 'mongoose';

const { Schema } = mongoose;
const guessSchema = new Schema({
    word: { type: String, required: true, match: /^[a-z]{5}$/ },
    result: { type: [{ type: String, enum: ['correct', 'present', 'absent'] }], required: true },
}, { _id: false });

// One document per student per Cairo day. Guesses are appended with a
// compare-and-set on `version`, so two tabs cannot both use the same turn.
const puzzleSchema = new Schema({
    studentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true, immutable: true },
    day: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/, immutable: true },
    guesses: { type: [guessSchema], default: [] },
    status: { type: String, enum: ['IN_PROGRESS', 'WON', 'LOST'], default: 'IN_PROGRESS' },
    version: { type: Number, required: true, default: 0 },
}, { timestamps: true, strict: 'throw' });
puzzleSchema.index({ studentId: 1, day: 1 }, { unique: true });

export const WordPuzzle = mongoose.models.MochiWorldWordPuzzle
    ?? mongoose.model('MochiWorldWordPuzzle', puzzleSchema, 'mochi_world_word_puzzles');

const oid = value => new mongoose.Types.ObjectId(String(value));

export function createWordPuzzleStore() {
    let indexes = null;
    const ensureIndexes = () => (indexes ??= WordPuzzle.createIndexes());
    return {
        async getOrCreate(studentId, day) {
            await ensureIndexes();
            try {
                return await WordPuzzle.findOneAndUpdate({ studentId: oid(studentId), day },
                    { $setOnInsert: { guesses: [], status: 'IN_PROGRESS', version: 0 } },
                    { returnDocument: 'after', upsert: true }).lean();
            } catch (error) {
                if (error?.code !== 11000) throw error;
                return WordPuzzle.findOne({ studentId: oid(studentId), day }).lean();
            }
        },
        // Returns the updated puzzle, or null when `version` is stale.
        appendGuess: (studentId, day, version, guess, status) => WordPuzzle.findOneAndUpdate(
            { studentId: oid(studentId), day, version, status: 'IN_PROGRESS' },
            { $push: { guesses: guess }, $set: { status }, $inc: { version: 1 } },
            { returnDocument: 'after', runValidators: true }).lean(),
    };
}

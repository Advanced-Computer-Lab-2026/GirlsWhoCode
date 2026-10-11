// Preview by default. Apply after taking a MongoDB backup:
// node --env-file=.env src/scripts/migrateCoursePlacements.js --apply
import mongoose from 'mongoose';
import { connectToDatabase } from '../config/db.js';
const apply = process.argv.includes('--apply');
const facultyForMajor = (value) => ['CS', 'DMET', 'MET'].includes(String(value).toUpperCase()) ? 'MET' : value;
try {
  await connectToDatabase();
  const collection = mongoose.connection.collection('courses');
  const cursor = collection.find({ 'curriculumPlacements.facultyOrMajor': { $exists: true } });
  let count = 0;
  for await (const doc of cursor) {
    const placements = (doc.curriculumPlacements ?? []).map((p) => {
      if (!Object.hasOwn(p, 'facultyOrMajor')) return p;
      const { facultyOrMajor, ...rest } = p;
      return { ...rest, faculty: facultyForMajor(facultyOrMajor), major: facultyOrMajor };
    });
    count += 1;
    console.log(`${apply ? 'Migrating' : 'Would migrate'} ${doc.courseCode}: ${JSON.stringify(placements)}`);
    if (apply) await collection.updateOne({ _id: doc._id }, { $set: { curriculumPlacements: placements } });
  }
  console.log(`${apply ? 'Migrated' : 'Previewed'} ${count} course(s).`);
} finally {
  await mongoose.disconnect();
}

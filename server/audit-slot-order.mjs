import mongoose from "mongoose";
import { CourseOffering } from "./src/models/CourseOffering.js";

const uri =
  process.env.MONGO_URI ||
  process.env.MONGODB_URI ||
  process.env.MONGO_URL;

if (!uri) throw new Error("Missing MongoDB URI");

console.log("Connecting to final_eval...");

await mongoose.connect(uri, {
  dbName: "final_eval",
  serverSelectionTimeoutMS: 15000
});

try {
  console.log("Connected:", mongoose.connection.db.databaseName);

  const offerings = await CourseOffering.find().lean();
  const failures = [];

  console.log("Found", offerings.length, "offerings");

  for (let i = 0; i < offerings.length; i += 10) {
    const batch = offerings.slice(i, i + 10);

    await Promise.all(batch.map(async offering => {
      const matched = await CourseOffering.countDocuments({
        _id: offering._id,
        slots: offering.slots
      }).maxTimeMS(15000);

      if (matched !== 1) {
        const failure = {
          offeringId: String(offering._id),
          courseId: String(offering.courseId),
          slots: offering.slots.length
        };

        failures.push(failure);
        console.log("MISMATCH:", failure.offeringId);
      }
    }));

    console.log(
      "Progress:",
      Math.min(i + 10, offerings.length),
      "/",
      offerings.length
    );
  }

  console.table(failures);
  console.log("Total:", offerings.length);
  console.log("Passing:", offerings.length - failures.length);
  console.log("Failing:", failures.length);
  console.log("READ ONLY - No database changes.");
} finally {
  await mongoose.disconnect();
}

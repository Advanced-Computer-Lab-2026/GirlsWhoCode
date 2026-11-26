import mongoose from "mongoose";
import { Schedule } from "./src/models/Schedule.js";

const DB = "final_eval";

const ORDER = [
  "courseOfferingId",
  "assignedSlotIds",
  "selectionType",
  "addedByExtraHoursRequestId"
];

const uri = process.env.MONGO_URI ||
            process.env.MONGODB_URI ||
            process.env.MONGO_URL;

if (!uri) throw new Error("Missing MongoDB URI");

console.log("Connecting to", DB);

await mongoose.connect(uri, {
  dbName: DB,
  serverSelectionTimeoutMS: 15000
});

try {
  const db = mongoose.connection.db;

  if (db.databaseName !== DB) {
    throw new Error("Wrong database");
  }

  const schedules = await Schedule.find().lean();
  const failures = [];

  console.log("Total schedules:", schedules.length);

  for (let i = 0; i < schedules.length; i += 10) {
    await Promise.all(
      schedules.slice(i, i + 10).map(async s => {
        const matched = await Schedule.countDocuments({
          _id: s._id,
          courseAssignments: s.courseAssignments
        }).maxTimeMS(15000);

        if (matched === 1) return;

        const assignments = s.courseAssignments || [];

        const missingDefault = assignments.filter(a =>
          !Object.hasOwn(a, "addedByExtraHoursRequestId")
        ).length;

        const wrongOrder = assignments.filter(a => {
          const keys = Object.keys(a);
          const expected = ORDER.filter(k =>
            Object.hasOwn(a, k)
          );
          return keys.join(",") !== expected.join(",");
        }).length;

        const unexpectedFields = assignments.filter(a =>
          Object.keys(a).some(k => !ORDER.includes(k))
        ).length;

        const failure = {
          scheduleId: String(s._id),
          assignments: assignments.length,
          missingDefault,
          wrongOrder,
          unexpectedFields
        };

        failures.push(failure);
        console.log("MISMATCH:", failure);
      })
    );

    console.log(
      "Progress:",
      Math.min(i + 10, schedules.length),
      "/",
      schedules.length
    );
  }

  console.table(failures);

  console.log("\n===== SUMMARY =====");
  console.log("Total:", schedules.length);
  console.log("Passing:", schedules.length - failures.length);
  console.log("Failing:", failures.length);
  console.log("READ ONLY - No database changes.");

} finally {
  await mongoose.disconnect();
}

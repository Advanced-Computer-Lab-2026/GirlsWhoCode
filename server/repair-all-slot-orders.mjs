import mongoose from "mongoose";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CourseOffering } from "./src/models/CourseOffering.js";

const APPLY = process.argv.includes("--apply");
const DB = "final_eval";

const ORDER = [
  "type",
  "groupNumber",
  "instructorIds",
  "day",
  "startTime",
  "endTime",
  "room",
  "maximumCapacity",
  "assignedStudentCount",
  "_id"
];

const uri = process.env.MONGO_URI ||
            process.env.MONGODB_URI ||
            process.env.MONGO_URL;

if (!uri) throw new Error("Missing MongoDB URI");

console.log("MODE:", APPLY ? "APPLY" : "DRY RUN");

await mongoose.connect(uri, {
  dbName: DB,
  serverSelectionTimeoutMS: 15000
});

const EJSON = mongoose.mongo.BSON.EJSON;
const results = [];

try {
  const db = mongoose.connection.db;

  if (db.databaseName !== DB) {
    throw new Error("Wrong database. Aborting.");
  }

  const collection = db.collection("courseofferings");

  const offerings = await collection.find(
    {},
    { promoteValues: false }
  ).toArray();

  const candidates = offerings.filter(o =>
    Array.isArray(o.slots) &&
    o.slots.some(s =>
      Object.keys(s).join(",") !== ORDER.join(",")
    )
  );

  console.log("Total offerings:", offerings.length);
  console.log("Ordering candidates:", candidates.length);

  let backupDir;

  if (APPLY) {
    backupDir = path.join(
      os.homedir(),
      "Downloads",
      "ACL-slot-order-backup-" + Date.now()
    );

    fs.mkdirSync(backupDir, { recursive: true });
    console.log("Backup directory:", backupDir);
  }

  async function processOffering(_id) {
    const session = await mongoose.startSession();
    let outcome;

    try {
      await session.withTransaction(async () => {
        const original = await collection.findOne(
          { _id },
          { session, promoteValues: false }
        );

        if (!original || !Array.isArray(original.slots)) {
          throw new Error("Offering missing");
        }

        const lean = await CourseOffering.findById(_id)
          .session(session)
          .lean();

        const matched = await CourseOffering.countDocuments({
          _id,
          slots: lean.slots
        }).session(session);

        if (matched === 1) {
          outcome = { status: "ALREADY_VALID", changed: 0 };
          return;
        }

        const normalized = original.slots.map(slot => {
          const keys = Object.keys(slot);

          if (
            keys.length !== ORDER.length ||
            ORDER.some(k =>
              !Object.prototype.hasOwnProperty.call(slot, k)
            )
          ) {
            throw new Error(
              "Unexpected slot fields; manual review required"
            );
          }

          return Object.fromEntries(
            ORDER.map(k => [k, slot[k]])
          );
        });

        const changed = original.slots.filter(s =>
          Object.keys(s).join(",") !== ORDER.join(",")
        ).length;

        const query = CourseOffering.findOne({
          _id,
          slots: lean.slots
        });

        query.cast(CourseOffering);

        const expected = query.getFilter().slots;

        const [check] = await collection.aggregate([
          { $match: { _id } },
          {
            $project: {
              wouldMatch: {
                $eq: [
                  { $literal: normalized },
                  { $literal: expected }
                ]
              }
            }
          }
        ], { session }).toArray();

        if (!changed || !check?.wouldMatch) {
          throw new Error(
            "Field ordering alone does not explain mismatch"
          );
        }

        if (!APPLY) {
          outcome = {
            status: "SAFE_TO_REPAIR",
            changed
          };
          return;
        }

        const backupPath = path.join(
          backupDir,
          `${_id}-${Date.now()}-${process.hrtime.bigint()}.json`
        );

        fs.writeFileSync(
          backupPath,
          EJSON.stringify(original, { relaxed: false }),
          { flag: "wx" }
        );

        const updated = await collection.updateOne(
          {
            _id,
            slots: original.slots,
            updatedAt: original.updatedAt ??
              { $exists: false }
          },
          {
            $set: {
              slots: normalized,
              updatedAt: new Date()
            }
          },
          { session }
        );

        if (updated.matchedCount !== 1 ||
            updated.modifiedCount !== 1) {
          throw new Error("Concurrent change detected");
        }

        const verified = await CourseOffering.findById(_id)
          .session(session)
          .lean();

        const verifiedMatches =
          await CourseOffering.countDocuments({
            _id,
            slots: verified.slots
          }).session(session);

        if (verifiedMatches !== 1) {
          throw new Error(
            "Verification failed; transaction rolled back"
          );
        }

        outcome = {
          status: "REPAIRED",
          changed
        };
      });

      return outcome;
    } finally {
      await session.endSession();
    }
  }

  for (let i = 0; i < candidates.length; i += 5) {
    const batch = candidates.slice(i, i + 5);

    await Promise.all(batch.map(async offering => {
      try {
        const outcome = await processOffering(offering._id);

        const result = {
          offeringId: String(offering._id),
          ...outcome
        };

        results.push(result);
        console.log(result.status, result.offeringId,
                    "slots:", result.changed);
      } catch (error) {
        results.push({
          offeringId: String(offering._id),
          status: "SKIPPED",
          reason: error.message
        });

        console.log(
          "SKIPPED",
          String(offering._id),
          error.message
        );
      }
    }));

    console.log(
      "Progress:",
      Math.min(i + 5, candidates.length),
      "/",
      candidates.length
    );
  }

  console.log("\n===== FINAL SUMMARY =====");

  for (const status of [
    "SAFE_TO_REPAIR",
    "REPAIRED",
    "ALREADY_VALID",
    "SKIPPED"
  ]) {
    console.log(
      status + ":",
      results.filter(r => r.status === status).length
    );
  }

  console.log(
    "Affected slot objects:",
    results.reduce((sum, r) => sum + (r.changed || 0), 0)
  );

  console.table(
    results.filter(r => r.status === "SKIPPED")
  );

  console.log(
    APPLY
      ? "Repair pass completed."
      : "DRY RUN - No database changes."
  );

} finally {
  await mongoose.disconnect();
}

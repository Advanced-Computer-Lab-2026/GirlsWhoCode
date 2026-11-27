import mongoose from "mongoose";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Schedule } from "./src/models/Schedule.js";

const DB = "final_eval";
const APPLY = process.argv.includes("--apply");

const ORDER = [
  "courseOfferingId",
  "assignedSlotIds",
  "selectionType",
  "addedByExtraHoursRequestId"
];

const REQUIRED = ORDER.slice(0, 3);
const DEFAULT_FIELD = ORDER[3];

const uri = process.env.MONGO_URI ||
            process.env.MONGODB_URI ||
            process.env.MONGO_URL;

if (!uri) throw new Error("Missing MongoDB URI");

console.log("MODE:", APPLY ? "APPLY" : "DRY RUN");

await mongoose.connect(uri, {
  dbName: DB,
  serverSelectionTimeoutMS: 15000
});

try {
  const db = mongoose.connection.db;

  if (db.databaseName !== DB) {
    throw new Error("Wrong database");
  }

  const collection = db.collection("schedules");
  const EJSON = mongoose.mongo.BSON.EJSON;

  const schedules = await Schedule.find().lean();

  const candidates = schedules.filter(s =>
    Array.isArray(s.courseAssignments) &&
    s.courseAssignments.some(a =>
      Object.keys(a).join(",") !== ORDER.join(",")
    )
  );

  console.log("Total schedules:", schedules.length);
  console.log("Candidates:", candidates.length);

  let backupDir;

  if (APPLY) {
    backupDir = path.join(
      os.homedir(),
      "Downloads",
      "ACL-schedule-backup-" + Date.now()
    );

    fs.mkdirSync(backupDir, { recursive: true });
    console.log("Backup directory:", backupDir);
  }

  const results = [];

  async function repair(_id) {
    const session = await mongoose.startSession();
    let outcome;

    try {
      await session.withTransaction(async () => {
        const original = await collection.findOne(
          { _id },
          { session, promoteValues: false }
        );

        const lean = await Schedule.findById(_id)
          .session(session)
          .lean();

        if (!original || !lean) {
          throw new Error("Schedule not found");
        }

        const matches = await Schedule.countDocuments({
          _id,
          courseAssignments: lean.courseAssignments
        }).session(session);

        if (matches === 1) {
          outcome = {
            status: "ALREADY_VALID",
            defaultsAdded: 0,
            reordered: 0
          };
          return;
        }

        let defaultsAdded = 0;
        let reordered = 0;

        const normalized = original.courseAssignments.map(a => {
          const keys = Object.keys(a);

          if (
            keys.some(k => !ORDER.includes(k)) ||
            REQUIRED.some(k => !Object.hasOwn(a, k))
          ) {
            throw new Error("Unexpected assignment structure");
          }

          const existingOrder = ORDER.filter(k =>
            Object.hasOwn(a, k)
          );

          if (keys.join(",") !== existingOrder.join(",")) {
            reordered++;
          }

          if (!Object.hasOwn(a, DEFAULT_FIELD)) {
            defaultsAdded++;
          }

          return Object.fromEntries(
            ORDER.map(k => [
              k,
              Object.hasOwn(a, k) ? a[k] : null
            ])
          );
        });

        const query = Schedule.findOne({
          _id,
          courseAssignments: lean.courseAssignments
        });

        query.cast(Schedule);

        const expected = query.getFilter().courseAssignments;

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

        if (!check?.wouldMatch) {
          throw new Error("Normalization does not resolve mismatch");
        }

        if (!APPLY) {
          outcome = {
            status: "SAFE_TO_REPAIR",
            defaultsAdded,
            reordered
          };
          return;
        }

        fs.writeFileSync(
          path.join(
            backupDir,
            `${_id}-${process.hrtime.bigint()}.json`
          ),
          EJSON.stringify(original, { relaxed: false }),
          { flag: "wx" }
        );

        const update = await collection.updateOne(
          {
            _id,
            courseAssignments: original.courseAssignments,
            updatedAt: original.updatedAt ??
              { $exists: false }
          },
          {
            $set: {
              courseAssignments: normalized,
              updatedAt: new Date()
            }
          },
          { session }
        );

        if (
          update.matchedCount !== 1 ||
          update.modifiedCount !== 1
        ) {
          throw new Error("Concurrent modification detected");
        }

        const verified = await Schedule.findById(_id)
          .session(session)
          .lean();

        const verifiedMatches =
          await Schedule.countDocuments({
            _id,
            courseAssignments: verified.courseAssignments
          }).session(session);

        if (verifiedMatches !== 1) {
          throw new Error("Verification failed; rolling back");
        }

        outcome = {
          status: "REPAIRED",
          defaultsAdded,
          reordered
        };
      });

      return outcome;

    } finally {
      await session.endSession();
    }
  }

  for (let i = 0; i < candidates.length; i += 5) {
    await Promise.all(
      candidates.slice(i, i + 5).map(async s => {
        try {
          const result = {
            scheduleId: String(s._id),
            ...await repair(s._id)
          };

          results.push(result);
          console.log(result);

        } catch (error) {
          results.push({
            scheduleId: String(s._id),
            status: "SKIPPED",
            reason: error.message
          });

          console.log("SKIPPED", String(s._id), error.message);
        }
      })
    );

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
    "Defaults added:",
    results.reduce((sum, r) => sum + (r.defaultsAdded || 0), 0)
  );

  console.log(
    "Assignments reordered:",
    results.reduce((sum, r) => sum + (r.reordered || 0), 0)
  );

  console.table(results.filter(r => r.status === "SKIPPED"));

  console.log(
    APPLY
      ? "Repair completed."
      : "DRY RUN - No database changes."
  );

} finally {
  await mongoose.disconnect();
}

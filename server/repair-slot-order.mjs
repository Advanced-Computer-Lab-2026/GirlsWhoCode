import mongoose from "mongoose";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CourseOffering } from "./src/models/CourseOffering.js";

const APPLY = process.argv.includes("--apply");
const DB = "final_eval";
const ID = "44180444cc0f09d19badf170";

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

const uri =
  process.env.MONGO_URI ||
  process.env.MONGODB_URI ||
  process.env.MONGO_URL ||
  process.env.DATABASE_URL;

if (!uri) {
  throw new Error("MongoDB connection variable not found.");
}

try {
  await mongoose.connect(uri, { dbName: DB });

  if (mongoose.connection.db.databaseName !== DB) {
    throw new Error("Wrong database. Aborting.");
  }

  const collection =
    mongoose.connection.db.collection("courseofferings");

  const _id = new mongoose.Types.ObjectId(ID);
  const EJSON = mongoose.mongo.BSON.EJSON;
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const original = await collection.findOne(
        { _id },
        { session, promoteValues: false }
      );

      if (!original || !Array.isArray(original.slots)) {
        throw new Error("Offering or slots not found.");
      }

      const lean = await CourseOffering.findById(_id)
        .session(session)
        .lean();

      const matched = await CourseOffering.countDocuments({
        _id,
        slots: lean.slots
      }).session(session);

      const normalized = original.slots.map(slot => {
        const keys = Object.keys(slot);

        if (
          keys.length !== ORDER.length ||
          ORDER.some(key =>
            !Object.prototype.hasOwnProperty.call(slot, key)
          )
        ) {
          throw new Error(
            "Unexpected slot fields in group " +
            slot.groupNumber
          );
        }

        return Object.fromEntries(
          ORDER.map(key => [key, slot[key]])
        );
      });

      const changed = original.slots.filter(slot =>
        Object.keys(slot).join(",") !== ORDER.join(",")
      );

      console.log("Database:", DB);
      console.log("Offering:", ID);
      console.log("Total slots:", original.slots.length);
      console.log("Current Mongoose matches:", matched);
      console.log("Slots requiring normalization:", changed.length);

      console.table(changed.map(slot => ({
        group: String(slot.groupNumber),
        type: slot.type,
        fields: Object.keys(slot).join(", ")
      })));

      if (matched === 1 || changed.length === 0) {
        console.log("No confirmed field-order repair needed.");
        return;
      }

      const casted = CourseOffering.findOne({
        _id,
        slots: lean.slots
      });

      casted.cast(CourseOffering);

      const expected = casted.getFilter().slots;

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

      console.log(
        "Normalized slots match expected:",
        check?.wouldMatch
      );

      if (!check?.wouldMatch) {
        throw new Error(
          "Field ordering alone does not explain the mismatch."
        );
      }

      if (!APPLY) {
        console.log("DRY RUN ONLY. No database changes.");
        return;
      }

      const backup = path.join(
        os.homedir(),
        "Downloads",
        `ACL-offering-backup-${ID}-${Date.now()}.json`
      );

      fs.writeFileSync(
        backup,
        EJSON.stringify(original, { relaxed: false })
      );

      console.log("Backup saved:", backup);

      const result = await collection.updateOne(
        {
          _id,
          slots: original.slots,
          updatedAt: original.updatedAt ?? { $exists: false }
        },
        {
          $set: {
            slots: normalized,
            updatedAt: new Date()
          }
        },
        { session }
      );

      if (result.matchedCount !== 1 ||
          result.modifiedCount !== 1) {
        throw new Error("Concurrent modification. Aborting.");
      }

      const verified = await CourseOffering.findById(_id)
        .session(session)
        .lean();

      const matches = await CourseOffering.countDocuments({
        _id,
        slots: verified.slots
      }).session(session);

      if (matches !== 1) {
        throw new Error(
          "Verification failed. Rolling back transaction."
        );
      }

      console.log("Normalization verified.");
    });

    if (APPLY) {
      console.log("Transaction completed.");
    }
  } finally {
    await session.endSession();
  }
} finally {
  await mongoose.disconnect();
}

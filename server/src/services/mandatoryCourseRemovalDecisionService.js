

import mongoose from "mongoose";

import { MandatoryCourseRemovalRequest } from "../models/MandatoryCourseRemovalRequest.js";
import { Schedule } from "../models/Schedule.js";
import { CourseOffering } from "../models/CourseOffering.js";

function fail(status, code, message) {
  throw Object.assign(new Error(message), { status, code });
}

function id(value) {
  return String(value);
}

export async function decideMandatoryCourseRemoval({
  requestId,
  decision,
  responseNote,
  coordinatorId,
}) {
  if (!mongoose.isValidObjectId(requestId)) {
    fail(400, "INVALID_REQUEST_ID", "Invalid request ID.");
  }

  if (!mongoose.isValidObjectId(coordinatorId)) {
    fail(401, "UNAUTHENTICATED", "Coordinator login required.");
  }

  if (!["APPROVED", "REJECTED"].includes(decision)) {
    fail(400, "INVALID_DECISION", "Invalid decision.");
  }

  if (
    typeof responseNote !== "string" ||
    responseNote.trim().length === 0 ||
    responseNote.trim().length > 2000
  ) {
    fail(
      400,
      "INVALID_RESPONSE_NOTE",
      "A response note of 1–2000 characters is required."
    );
  }

  const note = responseNote.trim();
  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      const request = await MandatoryCourseRemovalRequest
        .findById(requestId)
        .session(session);

      if (!request) {
        fail(404, "REQUEST_NOT_FOUND", "Request not found.");
      }

      if (request.status !== "PENDING") {
        fail(
          409,
          "REQUEST_ALREADY_DECIDED",
          "This request has already been processed."
        );
      }

      let removedFromDraft = false;
      let releasedSlotCount = 0;

      if (decision === "APPROVED") {
        const schedule = await Schedule.findOne({
          studentId: request.studentId,
          academicTermId: request.academicTermId,
          scheduleType: "ADVISING",
        })
          .session(session)
          .lean();

        if (schedule) {
          // Never edit a processed or review-stage schedule.
          if (schedule.state !== "DRAFT") {
            fail(
              409,
              "SCHEDULE_NOT_EDITABLE",
              "The advising schedule is no longer a draft."
            );
          }

          const offeringIds = schedule.courseAssignments.map(
            (assignment) => assignment.courseOfferingId
          );

          const offerings = await CourseOffering.find({
            _id: { $in: offeringIds },
            academicTermId: request.academicTermId,
          })
            .session(session)
            .lean();

          const offeringMap = new Map(
            offerings.map((offering) => [
              id(offering._id),
              offering,
            ])
          );

          const matchingAssignments = [];

          for (const assignment of schedule.courseAssignments) {
            const offering = offeringMap.get(
              id(assignment.courseOfferingId)
            );

            if (!offering) {
              fail(
                409,
                "INVALID_DRAFT_REFERENCE",
                "The draft references a missing course offering."
              );
            }

            if (id(offering.courseId) === id(request.courseId)) {
              matchingAssignments.push({
                assignment,
                offering,
              });
            }
          }

          for (const { assignment, offering } of matchingAssignments) {
            const slotIds = (assignment.assignedSlotIds ?? [])
              .map(id);

            if (new Set(slotIds).size !== slotIds.length) {
              fail(
                409,
                "DUPLICATE_SLOTS",
                "Duplicate assigned slots were found."
              );
            }

            if (slotIds.length > 0) {
              const slots = slotIds.map((slotId) =>
                offering.slots.find(
                  (slot) => id(slot._id) === slotId
                )
              );

              if (
                slots.some(
                  (slot) =>
                    !slot ||
                    !Number.isInteger(slot.assignedStudentCount) ||
                    slot.assignedStudentCount <= 0 ||
                    !Number.isInteger(slot.maximumCapacity) ||
                    slot.assignedStudentCount >
                      slot.maximumCapacity
                )
              ) {
                fail(
                  409,
                  "INCONSISTENT_CAPACITY",
                  "The assigned slot reservations are inconsistent."
                );
              }

              const changes = {};
              const arrayFilters = [];

              slots.forEach((slot, index) => {
                changes[
                  `slots.$[seat${index}].assignedStudentCount`
                ] = -1;

                arrayFilters.push({
                  [`seat${index}._id`]: slot._id,
                });
              });

              const release = await CourseOffering.updateOne(
                {
                  _id: offering._id,
                  academicTermId: request.academicTermId,
                  slots: offering.slots,
                },
                { $inc: changes },
                {
                  session,
                  runValidators: true,
                  arrayFilters,
                }
              );

              if (release.modifiedCount !== 1) {
                fail(
                  409,
                  "CAPACITY_CHANGED",
                  "Slot reservations changed. Reload and try again."
                );
              }

              releasedSlotCount += slots.length;
            }
          }

          if (matchingAssignments.length > 0) {
            const removedOfferingIds = new Set(
              matchingAssignments.map(({ assignment }) =>
                id(assignment.courseOfferingId)
              )
            );

            const remainingAssignments =
              schedule.courseAssignments.filter(
                (assignment) =>
                  !removedOfferingIds.has(
                    id(assignment.courseOfferingId)
                  )
              );

            const update = await Schedule.updateOne(
              {
                _id: schedule._id,
                studentId: request.studentId,
                academicTermId: request.academicTermId,
                scheduleType: "ADVISING",
                state: "DRAFT",
                version: schedule.version,
                updatedAt: schedule.updatedAt,
                courseAssignments: schedule.courseAssignments,
              },
              {
                $set: {
                  courseAssignments: remainingAssignments,
                },
                $inc: { version: 1 },
              },
              {
                session,
                runValidators: true,
              }
            );

            if (update.modifiedCount !== 1) {
              fail(
                409,
                "SCHEDULE_CHANGED",
                "The draft changed. Reload and try again."
              );
            }

            removedFromDraft = true;
          }
        }
      }

      // Approval is recorded here, so existing mandatory-course
      // calculations can exclude this course for the request's term.
      const updateRequest =
        await MandatoryCourseRemovalRequest.updateOne(
          {
            _id: request._id,
            status: "PENDING",
          },
          {
            $set: {
              status: decision,
              responseNote: note,
              respondedByUserId: coordinatorId,
              respondedAt: new Date(),
            },
          },
          {
            session,
            runValidators: true,
          }
        );

      if (updateRequest.modifiedCount !== 1) {
        fail(
          409,
          "REQUEST_ALREADY_DECIDED",
          "This request has already been processed."
        );
      }

      result = {
        requestId: id(request._id),
        status: decision,
        responseNote: note,
        removedFromDraft,
        releasedSlotCount,
      };
    });

    return result;
  } finally {
    await session.endSession();
  }
}

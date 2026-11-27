
import mongoose from "mongoose";

import { MandatoryCourseRemovalRequest } from "../models/MandatoryCourseRemovalRequest.js";
import { Schedule } from "../models/Schedule.js";
import { CourseOffering } from "../models/CourseOffering.js";

function fail(status, code, message) {
  throw Object.assign(new Error(message), {
    status,
    code,
  });
}

const asId = (value) => String(value);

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
    responseNote.trim().length < 1 ||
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

        // Approval is allowed even if there is no schedule. A ready schedule is
        // still unprocessed, so a removal returns it to DRAFT for revalidation.
        if (["DRAFT", "READY_FOR_STUDENT_REVIEW"].includes(schedule?.state)) {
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
              asId(offering._id),
              offering,
            ])
          );

          const matchingAssignments = [];

          for (const assignment of schedule.courseAssignments) {
            const offering = offeringMap.get(
              asId(assignment.courseOfferingId)
            );

            if (!offering) {
              fail(
                409,
                "INVALID_DRAFT_REFERENCE",
                "The draft references a missing course offering."
              );
            }

            if (
              asId(offering.courseId) ===
              asId(request.courseId)
            ) {
              matchingAssignments.push({
                assignment,
                offering,
              });
            }
          }

          if (matchingAssignments.length > 0) {
            const removedOfferingIds = new Set(
              matchingAssignments.map(({ offering }) =>
                asId(offering._id)
              )
            );

            const remainingAssignments =
              schedule.courseAssignments.filter(
                (assignment) =>
                  !removedOfferingIds.has(
                    asId(assignment.courseOfferingId)
                  )
              );

            // First update the draft with optimistic locking.
            // The transaction rolls back if any later step fails.
            const scheduleUpdate = await Schedule.updateOne(
              {
                _id: schedule._id,
                state: { $in: ["DRAFT", "READY_FOR_STUDENT_REVIEW"] },
                version: schedule.version,
              },
              {
                $set: {
                  courseAssignments: remainingAssignments,
                  ...(schedule.state === "READY_FOR_STUDENT_REVIEW"
                    ? { state: "DRAFT" }
                    : {}),
                },
                $inc: {
                  version: 1,
                },
              },
              { session }
            );

            if (scheduleUpdate.modifiedCount !== 1) {
              fail(
                409,
                "SCHEDULE_CHANGED",
                "The draft changed. Reload and try again."
              );
            }

            // Release each slot reservation.
            for (const {
              assignment,
              offering,
            } of matchingAssignments) {
              const slotIds = (
                assignment.assignedSlotIds ?? []
              ).map(asId);

              if (
                new Set(slotIds).size !== slotIds.length
              ) {
                fail(
                  409,
                  "DUPLICATE_SLOTS",
                  "Duplicate assigned slots were found."
                );
              }

              for (const slotId of slotIds) {
                const slot = offering.slots.find(
                  (item) => asId(item._id) === slotId
                );

                if (!slot) {
                  fail(
                    409,
                    "SLOT_NOT_FOUND",
                    "An assigned slot no longer exists."
                  );
                }

                const release =
                  await CourseOffering.updateOne(
                    {
                      _id: offering._id,
                      academicTermId:
                        request.academicTermId,
                      slots: {
                        $elemMatch: {
                          _id: slot._id,
                          assignedStudentCount: {
                            $gt: 0,
                          },
                        },
                      },
                    },
                    {
                      $inc: {
                        "slots.$.assignedStudentCount": -1,
                      },
                    },
                    {
                      session,
                      runValidators: true,
                    }
                  );

                if (release.modifiedCount !== 1) {
                  fail(
                    409,
                    "CAPACITY_CHANGED",
                    "Slot reservations changed. Reload and try again."
                  );
                }

                releasedSlotCount++;
              }
            }

            removedFromDraft = true;
          }
        }
      }

      // Save approval or rejection.
      // Existing mandatory-course calculations exclude
      // APPROVED requests for the relevant term.
      const requestUpdate =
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

      if (requestUpdate.modifiedCount !== 1) {
        fail(
          409,
          "REQUEST_ALREADY_DECIDED",
          "This request has already been processed."
        );
      }

      result = {
        requestId: asId(request._id),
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

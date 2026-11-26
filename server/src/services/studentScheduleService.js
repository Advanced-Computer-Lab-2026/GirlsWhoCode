
import { assertSchedulableOffering } from './courseOfferingTimetablePolicy.js';
import mongoose from "mongoose";
import { Schedule } from "../models/Schedule.js";
import { Student } from "../models/Student.js";
import { User } from "../models/User.js";
import { AcademicTerm } from "../models/AcademicTerm.js";
import { buildStudentDirectoryScope } from "./student-management/query.js";
import { CourseOffering } from "../models/CourseOffering.js";
import { Course } from "../models/Course.js";
import { StandardScheduleTemplate } from "../models/StandardScheduleTemplate.js";
import { createStudentInAppNotification } from "./studentFeatureService.js";
import {
  clockTimeToMinutes,
  isScheduleVisibleToStudent,
} from "./studentFeaturePolicy.js";

async function getStudentVisibleSchedule(
  studentId,
  academicTermId,
) {
  const student = await Student.findById(studentId);

  if (!student) {
    const error = new Error("Student not found.");
    error.code = "STUDENT_NOT_FOUND";
    throw error;
  }

  const schedule = await Schedule.findOne({
    studentId,
    academicTermId,
  });

  if (!schedule) {
    const error = new Error("Schedule not found.");
    error.code = "SCHEDULE_NOT_FOUND";
    throw error;
  }

  if (!isScheduleVisibleToStudent(student.studentType, schedule)) {
    const error = new Error(
      "The student's schedule is not available yet.",
    );
    error.code = "SCHEDULE_NOT_VISIBLE";
    throw error;
  }

  return { student, schedule };
}

export async function getRegisteredCourses(
  studentId,
  academicTermId,
) {
  const { schedule } = await getStudentVisibleSchedule(
    studentId,
    academicTermId,
  );

  // Avoid two sequential database round trips for every scheduled session.
  // Fetch the offerings and their courses in two bounded queries, preserving
  // assignment order, duplicates and the existing missing-reference errors.
  const offeringIds = schedule.courseAssignments.map((assignment) => assignment.courseOfferingId);
  const offerings = await CourseOffering.find({ _id: { $in: offeringIds } }).lean();
  const offeringById = new Map(offerings.map((offering) => [String(offering._id), offering]));
  const courses = await Course.find({ _id: { $in: offerings.map((offering) => offering.courseId) } }).lean();
  const courseById = new Map(courses.map((course) => [String(course._id), course]));
  const registeredCourses = schedule.courseAssignments.map((assignment) => {
    const offering = offeringById.get(String(assignment.courseOfferingId));
    if (!offering) {
      const error = new Error('Course offering not found.');
      error.code = 'COURSE_OFFERING_NOT_FOUND';
      throw error;
    }
    const course = courseById.get(String(offering.courseId));
    if (!course) {
      const error = new Error('Course not found.');
      error.code = 'COURSE_NOT_FOUND';
      throw error;
    }
    return {
      courseId: course._id,
      courseOfferingId: offering._id,
      code: course.courseCode,
      name: course.name,
      creditHours: course.creditHours,
    };
  });

  const totalRegisteredCreditHours =
    registeredCourses.reduce(
      (total, course) =>
        total + course.creditHours,
      0,
    );

  return {
    courses: registeredCourses,
    totalRegisteredCreditHours,
    scheduleState: schedule.state,
  };
}

export async function getRegisteredCourseDetails(
  studentId,
  academicTermId,
  courseOfferingId,
) {
  const { schedule } = await getStudentVisibleSchedule(
    studentId,
    academicTermId,
  );

  const assignment = schedule.courseAssignments.find(
    (item) =>
      item.courseOfferingId.toString() ===
      courseOfferingId,
  );

  if (!assignment) {
    const error = new Error(
      "This course is not registered in the student's schedule.",
    );
    error.code = "REGISTERED_COURSE_NOT_FOUND";
    throw error;
  }

  const offering = await CourseOffering.findById(
    courseOfferingId,
  );

  if (!offering) {
    const error = new Error("Course offering not found.");
    error.code = "COURSE_OFFERING_NOT_FOUND";
    throw error;
  }

  const course = await Course.findById(
    offering.courseId,
  );

  if (!course) {
    const error = new Error("Course not found.");
    error.code = "COURSE_NOT_FOUND";
    throw error;
  }

  const assignedSlotIds = new Set(
    assignment.assignedSlotIds.map((id) =>
      id.toString(),
    ),
  );

  const assignedSlots = offering.slots
    .filter((slot) =>
      assignedSlotIds.has(slot._id.toString()),
    )
    .map((slot) => ({
      _id: slot._id,
      type: slot.type,
      groupNumber: slot.groupNumber,
      day: slot.day,
      startTime: slot.startTime,
      endTime: slot.endTime,
      room: slot.room,
      instructorIds: slot.instructorIds,
    }));

  return {
    course: {
      courseId: course._id,
      courseOfferingId: offering._id,
      code: course.courseCode,
      name: course.name,
      creditHours: course.creditHours,
    },
    assignedSlots,
  };
}

function scheduleViewError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

export async function getStudentScheduleView({
  actor,
  currentStudentId,
  studentId,
  academicTermId,
}) {
  const student = await Student.findById(studentId)
    .select("_id studentType studentNumber")
    .lean();

  if (!student) {
    throw scheduleViewError(
      404,
      "STUDENT_NOT_FOUND",
      "Student not found.",
    );
  }

  const studentActors = [
    "normal_student",
    "advising_student",
  ];

  if (studentActors.includes(actor)) {
    if (
      String(currentStudentId) !==
      String(student._id)
    ) {
      throw scheduleViewError(
        403,
        "FORBIDDEN",
        "You can view only your own schedule.",
      );
    }

    const expectedType =
      actor === "normal_student"
        ? "NORMAL"
        : "ADVISING";

    if (student.studentType !== expectedType) {
      throw scheduleViewError(
        403,
        "FORBIDDEN",
        "Your account does not match this student profile.",
      );
    }
  } else if (actor === "advisor") {
    // Advisors remain restricted to Advising Student schedules.
    if (student.studentType !== "ADVISING") {
      throw scheduleViewError(
        404,
        "SCHEDULE_NOT_FOUND",
        "No advising schedule was found.",
      );
    }
  } else if (actor !== "coordinator" && actor !== "administrator") {
    throw scheduleViewError(
      403,
      "FORBIDDEN",
      "You cannot view this schedule.",
    );
  }

  const schedule = await Schedule.findOne({
    studentId,
    academicTermId,
  })
    .populate({
      path: "courseAssignments.courseOfferingId",
      select: "_id academicTermId courseId slots",
      populate: {
        path: "courseId",
        select:
          "_id courseCode name creditHours",
      },
    })
    .lean();

  if (!schedule) {
    throw scheduleViewError(
      404,
      "SCHEDULE_NOT_FOUND",
      "Schedule not found.",
    );
  }

  if (studentActors.includes(actor)) {
    if (
      !isScheduleVisibleToStudent(
        student.studentType,
        schedule,
      )
    ) {
      throw scheduleViewError(
        403,
        "SCHEDULE_NOT_VISIBLE",
        "The student's schedule is not available yet.",
      );
    }
  } else if (
    (actor === "advisor" || actor === "coordinator") &&
    schedule.scheduleType !== (student.studentType === "NORMAL" ? "STANDARD" : "ADVISING")
  ) {
    throw scheduleViewError(
      404,
      "SCHEDULE_NOT_FOUND",
      "The student's schedule type does not match their profile.",
    );
  } else if (
    actor === "coordinator" &&
    student.studentType === "NORMAL" &&
    !isScheduleVisibleToStudent("NORMAL", schedule)
  ) {
    // Keep Normal course registration visible only after standard schedule processing.
    throw scheduleViewError(
      403,
      "SCHEDULE_NOT_VISIBLE",
      "The standard schedule is not processed yet.",
    );
  }

  const scheduledDays = new Set();

  const courses =
    schedule.courseAssignments.map(
      (assignment) => {
        const offering =
          assignment.courseOfferingId;

        if (
          !offering ||
          !offering.courseId ||
          String(offering.academicTermId) !==
            String(academicTermId)
        ) {
          throw scheduleViewError(
            409,
            "SCHEDULE_DATA_INCONSISTENT",
            "The schedule references an unavailable course offering.",
          );
        }

        const slots =
          assignment.assignedSlotIds.map(
            (slotId) => {
              const slot = offering.slots.find(
                (candidate) =>
                  String(candidate._id) ===
                  String(slotId),
              );

              if (!slot) {
                throw scheduleViewError(
                  409,
                  "SCHEDULE_DATA_INCONSISTENT",
                  "The schedule references an unavailable slot.",
                );
              }

              scheduledDays.add(slot.day);

              let startMinute;
              let endMinute;

              try {
                startMinute =
                  clockTimeToMinutes(
                    slot.startTime,
                  );

                endMinute =
                  clockTimeToMinutes(
                    slot.endTime,
                  );
              } catch {
                throw scheduleViewError(
                  409,
                  "SCHEDULE_DATA_INCONSISTENT",
                  "A schedule slot has an invalid time.",
                );
              }

              if (
                endMinute <= startMinute
              ) {
                throw scheduleViewError(
                  409,
                  "SCHEDULE_DATA_INCONSISTENT",
                  "A schedule slot ends before it starts.",
                );
              }

              return {
                slotId: String(slot._id),
                type: slot.type,
                groupNumber:
                  slot.groupNumber,
                day: slot.day,
                startMinute,
                endMinute,
                room: slot.room,
              };
            },
          );

        return {
          courseOfferingId: String(
            offering._id,
          ),
          courseCode:
            offering.courseId.courseCode,
          courseName:
            offering.courseId.name,
          creditHours:
            offering.courseId.creditHours,
          selectionType:
            assignment.selectionType,
          slots,
        };
      },
    );

  return {
    schedule: {
      id: String(schedule._id),
      studentId: String(student._id),
      studentNumber: student.studentNumber,
      termId: String(
        schedule.academicTermId,
      ),
      scheduleType: schedule.scheduleType,
      state: schedule.state,
      version: schedule.version,
      updatedAt: schedule.updatedAt
        ? new Date(schedule.updatedAt).toISOString()
        : null,
      daysOff: [1, 2, 3, 4, 5, 6, 7].filter(
        (day) => !scheduledDays.has(day),
      ),
      courses,
    },
  };
}

/*
 * Requirement 30:
 * Coordinator assigns/reassigns a Normal Student
 * to a published standard schedule template.
 */
export async function readStandardScheduleStatuses(termId, studentIds) {
  const students = await Student.find({ _id: { $in: studentIds }, studentType: "NORMAL" })
    .select("_id").lean();
  const schedules = await Schedule.find({
    studentId: { $in: students.map(student => student._id) },
    academicTermId: termId,
  }).select("studentId scheduleType standardTemplateId version").lean();
  const templateIds = schedules.flatMap(schedule => schedule.standardTemplateId ? [schedule.standardTemplateId] : []);
  const templates = await StandardScheduleTemplate.find({ _id: { $in: templateIds }, academicTermId: termId })
    .select("studyGroupNumber").lean();
  const groups = new Map(templates.map(template => [String(template._id), template.studyGroupNumber]));
  const byStudent = new Map(schedules.map(schedule => [String(schedule.studentId), schedule]));
  return students.map(student => {
    const studentId = String(student._id);
    const schedule = byStudent.get(studentId);
    return schedule ? {
      studentId,
      type: schedule.scheduleType,
      templateId: schedule.standardTemplateId ? String(schedule.standardTemplateId) : null,
      groupNumber: groups.get(String(schedule.standardTemplateId)) ?? null,
      revision: `${schedule._id}:${schedule.version}`,
    } : { studentId, type: null };
  });
}

function standardScheduleOperation(schedule) {
  if (!schedule) return "assign";
  return schedule.scheduleType === "STANDARD" ? "reassign" : "blocked";
}

export async function readStandardScheduleAvailability({ termId, major, semester, groupId }) {
  const academicTermId = new mongoose.Types.ObjectId(termId);
  if (!await AcademicTerm.exists({ _id: academicTermId })) {
    throw scheduleViewError(404, "ACADEMIC_TERM_NOT_FOUND", "The selected academic term was not found.");
  }

  const templateId = groupId ? new mongoose.Types.ObjectId(groupId) : null;
  if (templateId && !await StandardScheduleTemplate.exists({
    _id: templateId, academicTermId, major, semester, publicationStatus: "PUBLISHED",
  })) {
    throw scheduleViewError(404, "PUBLISHED_TEMPLATE_NOT_FOUND", "The selected published group does not match these academic details.");
  }

  // Use the same roster as Step 3, then count by term-specific schedule status.
  const roster = buildStudentDirectoryScope(
    { studentType: "NORMAL", major, currentSemester: semester },
    { userCollection: User.collection.name },
  );
  const counts = await Student.aggregate([
    ...roster,
    { $lookup: {
      from: Schedule.collection.name,
      localField: "_id",
      foreignField: "studentId",
      pipeline: [{ $match: { academicTermId } }, { $project: { _id: 0, scheduleType: 1, standardTemplateId: 1 } }],
      as: "termSchedule",
    } },
    { $group: {
      _id: {
        hasSchedule: { $gt: [{ $size: "$termSchedule" }, 0] },
        scheduleType: { $first: "$termSchedule.scheduleType" },
        ...(templateId && { sameGroup: { $eq: [{ $first: "$termSchedule.standardTemplateId" }, templateId] } }),
      },
      count: { $sum: 1 },
    } },
  ]);
  const result = { matching: 0, assign: 0, reassign: 0, blocked: 0, ...(templateId && { sameGroup: 0 }) };
  for (const { _id, count } of counts) {
    const operation = standardScheduleOperation(_id.hasSchedule ? _id : null);
    result[operation === "reassign" && _id.sameGroup ? "sameGroup" : operation] += count;
    result.matching += count;
  }
  return result;
}

export async function assignStandardSchedule({
  studentId,
  academicTermId,
  templateId,
  mode,
  expectedRevision,
  templateUpdatedAt,
}) {
  const session =
    await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(
      async () => {
        const student =
          await Student.findById(
            studentId,
          ).session(session);

        if (!student) {
          throw scheduleViewError(
            404,
            "STUDENT_NOT_FOUND",
            "Student not found.",
          );
        }

        if (
          student.studentType !== "NORMAL"
        ) {
          throw scheduleViewError(
            409,
            "NORMAL_STUDENT_REQUIRED",
            "Standard schedule groups can only be assigned to Normal Students.",
          );
        }

        const template =
          await StandardScheduleTemplate.findOne(
            {
              _id: templateId,
              academicTermId,
              publicationStatus:
                "PUBLISHED",
            },
          ).session(session);

        if (!template) {
          throw scheduleViewError(
            404,
            "PUBLISHED_TEMPLATE_NOT_FOUND",
            "Published standard schedule template not found for this term.",
          );
        }

        if (templateUpdatedAt && new Date(template.updatedAt).getTime() !== Date.parse(templateUpdatedAt)) {
          throw scheduleViewError(409, "STANDARD_TEMPLATE_CHANGED", "The published group changed. Review the template again.");
        }

        if (
          template.major !== student.major
        ) {
          throw scheduleViewError(
            409,
            "TEMPLATE_MAJOR_MISMATCH",
            "The template major does not match the student's major.",
          );
        }

        if (
          template.semester !==
          student.currentSemester
        ) {
          throw scheduleViewError(
            409,
            "TEMPLATE_SEMESTER_MISMATCH",
            "The template semester does not match the student's current semester.",
          );
        }

        const existingSchedule =
          await Schedule.findOne({
            studentId,
            academicTermId,
          }).session(session);

        const operation = standardScheduleOperation(existingSchedule);
        if (operation === "blocked") {
          throw scheduleViewError(409, "SCHEDULE_TYPE_CONFLICT", "This student already has a non-standard schedule for this term.");
        }

        if (mode === "assign" && operation !== mode) {
          throw scheduleViewError(409, "STANDARD_SCHEDULE_EXISTS", "This student already has a standard schedule. Use Reassign Schedule.");
        }
        if (mode === "reassign") {
          if (operation !== mode) {
            throw scheduleViewError(409, "STANDARD_SCHEDULE_REQUIRED", "This student has no standard schedule for this term. Use Assign Schedule.");
          }
          if (String(existingSchedule.standardTemplateId) === String(template._id)) {
            throw scheduleViewError(409, "STANDARD_GROUP_UNCHANGED", "This student is already in the selected group.");
          }
          if (expectedRevision !== `${existingSchedule._id}:${existingSchedule.version}`) {
            throw scheduleViewError(409, "STANDARD_SCHEDULE_CHANGED", "The current schedule changed. Review the student's assignment again.");
          }
        }

        /*
         * If this is a reassignment,
         * decrement counts from old slots.
         */
        if (existingSchedule) {
          for (const assignment of
            existingSchedule.courseAssignments) {
            for (const slotId of
              assignment.assignedSlotIds) {
              const decrementResult =
                await CourseOffering.updateOne(
                  {
                    _id:
                      assignment.courseOfferingId,
                    slots: {
                      $elemMatch: {
                        _id: slotId,
                        assignedStudentCount:
                          { $gt: 0 },
                      },
                    },
                  },
                  {
                    $inc: {
                      "slots.$.assignedStudentCount":
                        -1,
                    },
                  },
                  { session },
                );

              if (
                decrementResult.modifiedCount !==
                1
              ) {
                throw scheduleViewError(
                  409,
                  "SLOT_COUNT_INCONSISTENT",
                  "An existing slot assignment has an invalid student count.",
                );
              }
            }
          }
        }

        /*
         * Validate new template slots
         * and reserve capacity.
         */
        for (const assignment of
          template.courseAssignments) {
          const offering =
            await CourseOffering.findOne({
              _id:
                assignment.courseOfferingId,
              academicTermId,
              isPublished: true,
            }).session(session);

          if (!offering) {
            throw scheduleViewError(
              409,
              "UNAVAILABLE_COURSE_OFFERING",
              "The selected template references an unavailable course offering.",
            );
          }

          await assertSchedulableOffering(offering, session);
          for (const slotId of
            assignment.assignedSlotIds) {
            const slot =
              offering.slots.id(slotId);

            if (!slot) {
              throw scheduleViewError(
                409,
                "INVALID_TEMPLATE_SLOT",
                "The selected template references a slot that does not belong to its course offering.",
              );
            }

            const incrementResult =
              await CourseOffering.updateOne(
                {
                  _id: offering._id,
                  slots: {
                    $elemMatch: {
                      _id: slotId,
                      assignedStudentCount: {
                        $lt:
                          slot.maximumCapacity,
                      },
                    },
                  },
                },
                {
                  $inc: {
                    "slots.$.assignedStudentCount":
                      1,
                  },
                },
                { session },
              );

            if (
              incrementResult.modifiedCount !==
              1
            ) {
              throw scheduleViewError(
                409,
                "SLOT_FULL",
                "One or more selected slots are already at maximum capacity.",
              );
            }
          }
        }

        /*
         * Standard template assignments become
         * mandatory assignments in the student's
         * copied schedule.
         */
        const copiedAssignments =
          template.courseAssignments.map(
            (assignment) => ({
              courseOfferingId:
                assignment.courseOfferingId,

              assignedSlotIds: [
                ...assignment.assignedSlotIds,
              ],

              selectionType:
                "MANDATORY",

              addedByExtraHoursRequestId:
                null,
            }),
          );

        let schedule;

        if (existingSchedule) {
          existingSchedule.standardTemplateId =
            template._id;

          existingSchedule.courseAssignments =
            copiedAssignments;

          existingSchedule.state =
            "PROCESSED";

          existingSchedule.version += 1;

          schedule =
            await existingSchedule.save({
              session,
            });
        } else {
          const createdSchedules =
            await Schedule.create(
              [
                {
                  studentId,
                  academicTermId,
                  scheduleType:
                    "STANDARD",
                  standardTemplateId:
                    template._id,
                  state: "PROCESSED",
                  version: 1,
                  courseAssignments:
                    copiedAssignments,
                },
              ],
              { session },
            );

          schedule =
            createdSchedules[0];
        }

        student.workflowStatus =
          "schedule_assigned";
        student.blockingStep = null;

        student.workflowLastUpdatedAt =
          new Date();

        await student.save({
          session,
        });

        // Persist the notification with the assignment so neither can commit alone.
        // Recipient and eligibility come from the validated student, never request input.
        // Replaying this version deduplicates; a new assignment operation increments
        // the version and is a distinct event, including a repeated HTTP request.
        await createStudentInAppNotification({
          recipientUserId: student.userId,
          type: "SCHEDULE_PROCESSED",
          message: `Your standard schedule for study group ${template.studyGroupNumber} has been processed and is ready to view.`,
          relatedEntityType: "Schedule",
          relatedEntityId: schedule._id,
          dedupeKey: `schedule:${schedule._id}:processed:${schedule.version}`,
          session,
        });

        result = {
          scheduleId: String(
            schedule._id,
          ),

          studentId: String(
            student._id,
          ),

          academicTermId: String(
            academicTermId,
          ),

          standardTemplateId: String(
            template._id,
          ),

          studyGroupNumber:
            template.studyGroupNumber,

          state: schedule.state,

          version: schedule.version,
        };
      },
    );

    return result;
  } finally {
    await session.endSession();
  }
}

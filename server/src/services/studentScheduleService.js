import { Schedule } from "../models/Schedule.js";
import { Student } from "../models/Student.js";
import { CourseOffering } from "../models/CourseOffering.js";
import { Course } from "../models/Course.js";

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

  if (
    student.studentType === "NORMAL" &&
    schedule.state !== "PROCESSED"
  ) {
    const error = new Error(
      "The student's schedule is not available yet.",
    );
    error.code = "SCHEDULE_NOT_VISIBLE";
    throw error;
  }

  if (
    student.studentType === "ADVISING" &&
    !["READY_FOR_STUDENT_REVIEW", "PROCESSED"].includes(
      schedule.state,
    )
  ) {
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

  const registeredCourses = [];

  for (const assignment of schedule.courseAssignments) {
    const offering = await CourseOffering.findById(
      assignment.courseOfferingId,
    );

    if (!offering) {
      const error = new Error("Course offering not found.");
      error.code = "COURSE_OFFERING_NOT_FOUND";
      throw error;
    }

    const course = await Course.findById(offering.courseId);

    if (!course) {
      const error = new Error("Course not found.");
      error.code = "COURSE_NOT_FOUND";
      throw error;
    }

    registeredCourses.push({
      courseId: course._id,
      courseOfferingId: offering._id,
      courseCode: course.courseCode,
      name: course.name,
      creditHours: course.creditHours,
    });
  }

  const totalRegisteredCreditHours =
    registeredCourses.reduce(
      (total, course) =>
        total + course.creditHours,
      0,
    );

  return {
    courses: registeredCourses,
    totalRegisteredCreditHours,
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
      courseCode: course.courseCode,
      name: course.name,
      creditHours: course.creditHours,
    },
    assignedSlots,
  };
}
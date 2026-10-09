import { StandardScheduleTemplate } from "../models/StandardScheduleTemplate.js";
import { AcademicTerm } from "../models/AcademicTerm.js";
import { CourseOffering } from "../models/CourseOffering.js";

// Validates that:
// 1. Every course offering exists.
// 2. Every offering belongs to the template's academic term.
// 3. Every selected slot belongs to its course offering.
// 4. When required, every offering is published.
async function validateCourseAssignments(
  academicTermId,
  courseAssignments,
  requirePublishedOfferings = false,
) {
  for (const assignment of courseAssignments) {
    const offering = await CourseOffering.findById(
      assignment.courseOfferingId,
    );

    if (!offering) {
      const error = new Error("Course offering not found.");
      error.code = "COURSE_OFFERING_NOT_FOUND";
      throw error;
    }

    if (
      offering.academicTermId.toString() !==
      academicTermId.toString()
    ) {
      const error = new Error(
        "Course offering does not belong to the selected academic term.",
      );
      error.code = "COURSE_OFFERING_TERM_MISMATCH";
      throw error;
    }

    const offeringSlotIds = new Set(
      offering.slots.map((slot) => slot._id.toString()),
    );

    const allSlotsBelongToOffering =
      assignment.assignedSlotIds.every((slotId) =>
        offeringSlotIds.has(slotId.toString()),
      );

    if (!allSlotsBelongToOffering) {
      const error = new Error(
        "One or more selected slots do not belong to the selected course offering.",
      );
      error.code = "INVALID_ASSIGNED_SLOT";
      throw error;
    }

    if (requirePublishedOfferings && !offering.isPublished) {
      const error = new Error(
        "A published standard schedule template cannot reference an unpublished course offering.",
      );
      error.code = "UNPUBLISHED_COURSE_OFFERING";
      throw error;
    }
  }
}

export async function createStandardScheduleTemplate({
  academicTermId,
  major,
  semester,
  studyGroupNumber,
  courseAssignments,
}) {
  const academicTerm = await AcademicTerm.findById(
    academicTermId,
  );

  if (!academicTerm) {
    const error = new Error("Academic term not found.");
    error.code = "ACADEMIC_TERM_NOT_FOUND";
    throw error;
  }

  // New templates start as DRAFT, so their offerings do not
  // have to be published yet.
  await validateCourseAssignments(
    academicTermId,
    courseAssignments,
    false,
  );

  const existingTemplate =
    await StandardScheduleTemplate.findOne({
      academicTermId,
      major,
      semester,
      studyGroupNumber,
    });

  if (existingTemplate) {
    const error = new Error(
      "A standard schedule template already exists for this term, major, semester, and study group.",
    );
    error.code = "STANDARD_TEMPLATE_ALREADY_EXISTS";
    throw error;
  }

  const template =
    await StandardScheduleTemplate.create({
      academicTermId,
      major,
      semester,
      studyGroupNumber,
      publicationStatus: "DRAFT",
      courseAssignments,
    });

  return template;
}

export async function updateStandardScheduleTemplate(
  templateId,
  {
    major,
    semester,
    studyGroupNumber,
    courseAssignments,
  },
) {
  const template =
    await StandardScheduleTemplate.findById(templateId);

  if (!template) {
    const error = new Error(
      "Standard schedule template not found.",
    );
    error.code = "STANDARD_TEMPLATE_NOT_FOUND";
    throw error;
  }

  // If this template is already PUBLISHED, it must continue
  // referencing only published course offerings.
  await validateCourseAssignments(
    template.academicTermId,
    courseAssignments,
    template.publicationStatus === "PUBLISHED",
  );

  const duplicateTemplate =
    await StandardScheduleTemplate.findOne({
      _id: { $ne: templateId },
      academicTermId: template.academicTermId,
      major,
      semester,
      studyGroupNumber,
    });

  if (duplicateTemplate) {
    const error = new Error(
      "Another standard schedule template already exists for this term, major, semester, and study group.",
    );
    error.code = "STANDARD_TEMPLATE_ALREADY_EXISTS";
    throw error;
  }

  template.major = major;
  template.semester = semester;
  template.studyGroupNumber = studyGroupNumber;
  template.courseAssignments = courseAssignments;

  await template.save();

  return template;
}

export async function listStandardScheduleTemplatesByTerm(
  termId,
  page = 1,
  pageSize = 20,
) {
  const skip = (page - 1) * pageSize;

  const [templates, total] = await Promise.all([
    StandardScheduleTemplate.find({
      academicTermId: termId,
    })
      .sort({
        major: 1,
        semester: 1,
        studyGroupNumber: 1,
      })
      .skip(skip)
      .limit(pageSize),

    StandardScheduleTemplate.countDocuments({
      academicTermId: termId,
    }),
  ]);

  return {
    templates,

    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  };
}

export async function updateStandardScheduleTemplatePublication(
  templateId,
  publicationStatus,
) {
  const template =
    await StandardScheduleTemplate.findById(templateId);

  if (!template) {
    const error = new Error(
      "Standard schedule template not found.",
    );
    error.code = "STANDARD_TEMPLATE_NOT_FOUND";
    throw error;
  }

  // Before publishing, verify every referenced offering is
  // published and every saved slot still belongs to that offering.
  if (publicationStatus === "PUBLISHED") {
    await validateCourseAssignments(
      template.academicTermId,
      template.courseAssignments,
      true,
    );
  }

  template.publicationStatus = publicationStatus;

  await template.save();

  return template;
}
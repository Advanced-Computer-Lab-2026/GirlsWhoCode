import mongoose from 'mongoose';
import { z } from 'zod';

import { Course } from '../models/Course.js';

const REQUIRED_HEADERS = [
  'courseCode',
  'name',
  'creditHours',
  'courseType',
  'faculty',
  'major',
  'recommendedSemester',
  'offeringSeason',
  'prerequisites',
];

const COURSE_TYPES = ['CORE', 'ELECTIVE', 'HUMA'];
const OFFERING_SEASONS = [
  'WINTER',
  'SPRING',
  'SUMMER',
];

const ENGLISH_COURSE_CODES = new Set([
  'AS102',
  'SM101',
  'CPS402',
  'RPW401',
]);

const parsedRowSchema = z
  .object({
    courseCode: z
      .string()
      .min(1, 'Course code is required.'),

    name: z
      .string()
      .min(1, 'Course name is required.'),

    creditHours: z
      .number()
      .min(
        0,
        'Credit hours must be 0 or greater.',
      ),

    courseType: z.enum(COURSE_TYPES),

    faculty: z.string().min(1, 'Faculty is required.'),
    major: z.string().min(1, 'Major is required.'),

    recommendedSemester: z
      .number()
      .int()
      .min(
        1,
        'Recommended semester must be at least 1.',
      ).optional(),

    offeringSeasons: z
      .array(z.enum(OFFERING_SEASONS))
      .min(1),

    prerequisites: z.array(
      z.string().min(1),
    ),
  })
  .strict();

export class CourseCsvImportValidationError extends Error {
  constructor(message, rowErrors = []) {
    super(message);

    this.name =
      'CourseCsvImportValidationError';

    this.code =
      'COURSE_CSV_VALIDATION_ERROR';

    this.rowErrors = rowErrors;
  }
}

export function normalizeCourseCode(
  courseCode,
) {
  return courseCode
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export function isEnglishRequirement(
  courseCode,
) {
  return ENGLISH_COURSE_CODES.has(
    normalizeCourseCode(courseCode),
  );
}

function uniqueSorted(values) {
  return [...new Set(values)].sort();
}

function sameStringArray(left, right) {
  const normalizedLeft =
    uniqueSorted(left);

  const normalizedRight =
    uniqueSorted(right);

  return (
    normalizedLeft.length ===
      normalizedRight.length &&
    normalizedLeft.every(
      (value, index) =>
        value === normalizedRight[index],
    )
  );
}

function splitPipeSeparated(
  value,
  mapper = (item) => item,
) {
  if (!value.trim()) {
    return [];
  }

  return uniqueSorted(
    value
      .split('|')
      .map((item) =>
        mapper(item.trim()),
      )
      .filter(Boolean),
  );
}

function parseNumber(value) {
  if (!value.trim()) {
    return Number.NaN;
  }

  return Number(value);
}

export function parseCsv(csvText) {
  if (
    typeof csvText !== 'string' ||
    csvText.trim().length === 0
  ) {
    throw new CourseCsvImportValidationError(
      'The CSV file is empty.',
    );
  }

  const text = csvText.replace(
    /^\uFEFF/,
    '',
  );

  const rows = [];

  let row = [];
  let cell = '';
  let inQuotes = false;

  for (
    let index = 0;
    index < text.length;
    index += 1
  ) {
    const character = text[index];
    const nextCharacter =
      text[index + 1];

    if (character === '"') {
      if (
        inQuotes &&
        nextCharacter === '"'
      ) {
        cell += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }

      continue;
    }

    if (
      !inQuotes &&
      character === ','
    ) {
      row.push(cell);
      cell = '';

      continue;
    }

    if (
      !inQuotes &&
      (character === '\n' ||
        character === '\r')
    ) {
      if (
        character === '\r' &&
        nextCharacter === '\n'
      ) {
        index += 1;
      }

      row.push(cell);
      cell = '';

      if (
        row.some(
          (value) =>
            value.trim() !== '',
        )
      ) {
        rows.push(row);
      }

      row = [];

      continue;
    }

    cell += character;
  }

  if (inQuotes) {
    throw new CourseCsvImportValidationError(
      'The CSV contains an unclosed quoted value.',
    );
  }

  row.push(cell);

  if (
    row.some(
      (value) => value.trim() !== '',
    )
  ) {
    rows.push(row);
  }

  return rows;
}

function validateHeaders(headers) {
  const trimmedHeaders =
    headers.map((header) =>
      header.trim(),
    );

  const missingHeaders =
    REQUIRED_HEADERS.filter(
      (requiredHeader) =>
        !trimmedHeaders.includes(
          requiredHeader,
        ),
    );

  const unexpectedHeaders =
    trimmedHeaders.filter(
      (header) =>
        !REQUIRED_HEADERS.includes(
          header,
        ),
    );

  const duplicateHeaders =
    trimmedHeaders.filter(
      (header, index) =>
        trimmedHeaders.indexOf(
          header,
        ) !== index,
    );

  if (
    missingHeaders.length > 0 ||
    unexpectedHeaders.length > 0 ||
    duplicateHeaders.length > 0 ||
    trimmedHeaders.length !==
      REQUIRED_HEADERS.length
  ) {
    const details = [];

    if (
      missingHeaders.length > 0
    ) {
      details.push(
        `Missing column(s): ${missingHeaders.join(
          ', ',
        )}`,
      );
    }

    if (
      unexpectedHeaders.length > 0
    ) {
      details.push(
        `Unexpected column(s): ${uniqueSorted(
          unexpectedHeaders,
        ).join(', ')}`,
      );
    }

    if (
      duplicateHeaders.length > 0
    ) {
      details.push(
        `Duplicate column(s): ${uniqueSorted(
          duplicateHeaders,
        ).join(', ')}`,
      );
    }

    throw new CourseCsvImportValidationError(
      `Invalid CSV header. ${details.join(
        '. ',
      )}`,
    );
  }

  return trimmedHeaders;
}

function rowToObject(
  headers,
  cells,
) {
  const rowObject = {};

  headers.forEach(
    (header, index) => {
      rowObject[header] =
        cells[index] ?? '';
    },
  );

  return rowObject;
}

function parseRow(rowObject) {
  return {
    courseCode:
      normalizeCourseCode(
        rowObject.courseCode,
      ),

    name: rowObject.name.trim(),

    creditHours: parseNumber(
      rowObject.creditHours,
    ),

    courseType:
      rowObject.courseType
        .trim()
        .toUpperCase(),

    faculty: rowObject.faculty.trim(),
    major: rowObject.major.trim(),
    recommendedSemester: rowObject.recommendedSemester.trim()
      ? parseNumber(rowObject.recommendedSemester)
      : undefined,

    offeringSeasons:
      splitPipeSeparated(
        rowObject.offeringSeason,
        (season) =>
          season.toUpperCase(),
      ),

    prerequisites:
      splitPipeSeparated(
        rowObject.prerequisites,
        normalizeCourseCode,
      ),
  };
}

function zodIssuesToRowErrors(
  rowNumber,
  issues,
) {
  return issues.map((issue) => ({
    row: rowNumber,

    field:
      issue.path[0] ?? 'row',

    message: issue.message,
  }));
}

function validateColumnCount(
  rowNumber,
  cells,
  expectedCount,
) {
  if (
    cells.length === expectedCount
  ) {
    return null;
  }

  return {
    row: rowNumber,
    field: 'row',

    message:
      `Expected ${expectedCount} columns ` +
      `but found ${cells.length}.`,
  };
}

function sharedFieldsConflict(
  existing,
  incoming,
) {
  return (
    existing.name !==
      incoming.name ||
    existing.creditHours !==
      incoming.creditHours ||
    existing.courseType !==
      incoming.courseType ||
    !sameStringArray(
      existing.offeringSeasons,
      incoming.offeringSeasons,
    ) ||
    !sameStringArray(
      existing.prerequisites,
      incoming.prerequisites,
    )
  );
}

function duplicatePlacement(
  existingPlacements,
  incomingPlacement,
) {
  return existingPlacements.some(
    (placement) =>
      placement.faculty === incomingPlacement.faculty &&
      placement.major === incomingPlacement.major &&
      placement.recommendedSemester ===
        incomingPlacement.recommendedSemester,
  );
}

export function buildCourseImportPlan(
  csvText,
) {
  const rows = parseCsv(csvText);

  if (rows.length < 2) {
    throw new CourseCsvImportValidationError(
      'The CSV must contain a header row and at least one course row.',
    );
  }

  const headers =
    validateHeaders(rows[0]);

  const rowErrors = [];

  const groupedCourses =
    new Map();

  for (
    let index = 1;
    index < rows.length;
    index += 1
  ) {
    const cells = rows[index];

    const rowNumber =
      index + 1;

    const columnCountError =
      validateColumnCount(
        rowNumber,
        cells,
        headers.length,
      );

    if (columnCountError) {
      rowErrors.push(
        columnCountError,
      );

      continue;
    }

    const parsedRow = parseRow(
      rowToObject(
        headers,
        cells,
      ),
    );

    const validationResult =
      parsedRowSchema.safeParse(
        parsedRow,
      );

    if (
      !validationResult.success
    ) {
      rowErrors.push(
        ...zodIssuesToRowErrors(
          rowNumber,
          validationResult.error
            .issues,
        ),
      );

      continue;
    }

    const validRow =
      validationResult.data;

    if (
      validRow.prerequisites.includes(
        validRow.courseCode,
      )
    ) {
      rowErrors.push({
        row: rowNumber,

        field:
          'prerequisites',

        message:
          'A course cannot be its own prerequisite.',
      });

      continue;
    }

    const placement = {
      faculty: validRow.faculty,
      major: validRow.major,

      recommendedSemester:
        validRow.recommendedSemester,
    };

    const existingGroup =
      groupedCourses.get(
        validRow.courseCode,
      );

    if (!existingGroup) {
      groupedCourses.set(
        validRow.courseCode,
        {
          courseCode:
            validRow.courseCode,

          name:
            validRow.name,

          creditHours:
            validRow.creditHours,

          courseType:
            validRow.courseType,

          curriculumPlacements: [
            placement,
          ],

          offeringSeasons:
            validRow.offeringSeasons,

          prerequisites:
            validRow.prerequisites,

          sourceRows: [
            rowNumber,
          ],
        },
      );

      continue;
    }

    if (
      sharedFieldsConflict(
        existingGroup,
        validRow,
      )
    ) {
      rowErrors.push({
        row: rowNumber,

        field:
          'courseCode',

        message:
          `Course ${validRow.courseCode} appears more than once with conflicting ` +
          'name, credit hours, course type, offering season, or prerequisites.',
      });

      continue;
    }

    if (
      duplicatePlacement(
        existingGroup
          .curriculumPlacements,

        placement,
      )
    ) {
      rowErrors.push({
        row: rowNumber,

        field:
          'curriculumPlacements',

        message:
          `Course ${validRow.courseCode} repeats the same faculty/major and ` +
          'recommended-semester placement.',
      });

      continue;
    }

    existingGroup
      .curriculumPlacements
      .push(placement);

    existingGroup.sourceRows.push(
      rowNumber,
    );
  }

  if (
    rowErrors.length > 0
  ) {
    throw new CourseCsvImportValidationError(
      'The CSV contains invalid rows. No courses were imported.',
      rowErrors,
    );
  }

  return [
    ...groupedCourses.values(),
  ];
}

function buildMissingPrerequisiteErrors(
  plan,
  missingCodes,
) {
  const missingSet =
    new Set(missingCodes);

  const errors = [];

  for (
    const course of plan
  ) {
    const missingForCourse =
      course.prerequisites.filter(
        (courseCode) =>
          missingSet.has(
            courseCode,
          ),
      );

    if (
      missingForCourse.length ===
      0
    ) {
      continue;
    }

    for (
      const rowNumber of
        course.sourceRows
    ) {
      errors.push({
        row: rowNumber,

        field:
          'prerequisites',

        message:
          `Prerequisite course(s) not found: ` +
          `${missingForCourse.join(
            ', ',
          )}.`,
      });
    }
  }

  return errors;
}

export async function importCoursesFromCsv(
  csvText,
) {
  const plan =
    buildCourseImportPlan(
      csvText,
    );

  const importCodes =
    plan.map(
      (course) =>
        course.courseCode,
    );

  const session =
    await mongoose.startSession();

  let created = 0;
  let updated = 0;

  try {
    await session.withTransaction(
      async () => {
        const existingCourses =
          await Course.find({
            courseCode: {
              $in: importCodes,
            },
          }).session(session);

        const existingByCode =
          new Map(
            existingCourses.map(
              (course) => [
                course.courseCode,
                course,
              ],
            ),
          );

        created =
          importCodes.filter(
            (courseCode) =>
              !existingByCode.has(
                courseCode,
              ),
          ).length;

        updated =
          importCodes.length -
          created;

        const savedByCode =
          new Map();

        for (
          const courseInput of
            plan
        ) {
          const course =
            existingByCode.get(
              courseInput.courseCode,
            ) ?? new Course();

          course.courseCode =
            courseInput.courseCode;

          course.name =
            courseInput.name;

          course.creditHours =
            courseInput.creditHours;

          course.courseType =
            courseInput.courseType;

          course.curriculumPlacements =
            courseInput.curriculumPlacements;

          course.offeringSeasons =
            courseInput.offeringSeasons;

          course.isEnglishRequirement =
            isEnglishRequirement(
              courseInput.courseCode,
            );

          course.prerequisites =
            [];

          await course.save({
            session,
          });

          savedByCode.set(
            course.courseCode,
            course,
          );
        }

        const prerequisiteCodes =
          uniqueSorted(
            plan.flatMap(
              (course) =>
                course.prerequisites,
            ),
          );

        if (
          prerequisiteCodes.length ===
          0
        ) {
          return;
        }

        const prerequisiteCourses =
          await Course.find({
            courseCode: {
              $in:
                prerequisiteCodes,
            },
          }).session(session);

        const prerequisitesByCode =
          new Map(
            prerequisiteCourses.map(
              (course) => [
                course.courseCode,
                course,
              ],
            ),
          );

        const missingCodes =
          prerequisiteCodes.filter(
            (courseCode) =>
              !prerequisitesByCode.has(
                courseCode,
              ),
          );

        if (
          missingCodes.length > 0
        ) {
          throw new CourseCsvImportValidationError(
            'The CSV contains prerequisite course codes that do not exist. No courses were imported.',

            buildMissingPrerequisiteErrors(
              plan,
              missingCodes,
            ),
          );
        }

        for (
          const courseInput of
            plan
        ) {
          const course =
            savedByCode.get(
              courseInput.courseCode,
            );

          course.prerequisites =
            courseInput.prerequisites.map(
              (courseCode) =>
                prerequisitesByCode.get(
                  courseCode,
                )._id,
            );

          await course.save({
            session,
          });
        }
      },
    );

    return {
      created,
      updated,
      total: plan.length,
    };
  } finally {
    await session.endSession();
  }
}

export { REQUIRED_HEADERS };
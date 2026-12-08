import { AcademicTerm } from '../models/AcademicTerm.js';

function toUtcDate(dateString) {
    return new Date(`${dateString}T00:00:00.000Z`);
}

function validateDateRange(startDate, endDate, fieldName) {
    if (startDate > endDate) {
        const error = new Error(
            `${fieldName} start date cannot be after its end date.`
        );

        error.code = 'INVALID_DATE_RANGE';

        throw error;
    }
}

function validateAcademicTermDates(term) {
    validateDateRange(
        term.registrationStartDate,
        term.registrationEndDate,
        'Registration'
    );

    validateDateRange(
        term.termStartDate,
        term.termEndDate,
        'Term'
    );

    validateDateRange(
        term.teachingStartDate,
        term.teachingEndDate,
        'Teaching'
    );
}

function convertDateFields(data) {
    const result = { ...data };

    const dateFields = [
        'registrationStartDate',
        'registrationEndDate',
        'termStartDate',
        'termEndDate',
        'teachingStartDate',
        'teachingEndDate',
        'advisingDeadline',
        'wholeScheduleSwapDeadline',
    ];

    for (const field of dateFields) {
        if (result[field] !== undefined) {
            result[field] = toUtcDate(result[field]);
        }
    }

    return result;
}

export function prepareAcademicTerm(data) {
    const termData = convertDateFields(data);
    validateAcademicTermDates(termData);
    return termData;
}

export async function createAcademicTerm(data, { session } = {}) {
    const prepared = prepareAcademicTerm(data);
    if (session) return (await AcademicTerm.create([prepared], { session }))[0];
    return AcademicTerm.create(prepared);
}

export async function updateAcademicTerm(termId, updates) {
    const academicTerm =
        await AcademicTerm.findById(termId);

    if (!academicTerm) {
        return null;
    }

    const convertedUpdates =
        convertDateFields(updates);

    const resultingTerm = {
        registrationStartDate:
            convertedUpdates.registrationStartDate ??
            academicTerm.registrationStartDate,

        registrationEndDate:
            convertedUpdates.registrationEndDate ??
            academicTerm.registrationEndDate,

        termStartDate:
            convertedUpdates.termStartDate ??
            academicTerm.termStartDate,

        termEndDate:
            convertedUpdates.termEndDate ??
            academicTerm.termEndDate,

        teachingStartDate:
            convertedUpdates.teachingStartDate ??
            academicTerm.teachingStartDate,

        teachingEndDate:
            convertedUpdates.teachingEndDate ??
            academicTerm.teachingEndDate,
    };

    validateAcademicTermDates(resultingTerm);

    Object.assign(
        academicTerm,
        convertedUpdates
    );

    return academicTerm.save();
}

export async function getAcademicTermByYearAndSeason(
    academicYear,
    season
) {
    return AcademicTerm.findOne({
        academicYear,
        season,
    });
}

export async function getAcademicTermById(termId) {
    return AcademicTerm.findById(termId);
}

export async function getAcademicTerms() {
    return AcademicTerm.find()
        .sort({
            academicYear: -1,
            season: 1,
        })
        .lean();
}
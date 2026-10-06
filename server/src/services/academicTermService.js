import { AcademicTerm } from '../models/AcademicTerm.js';

function toUtcDate(dateString) {
    return new Date(`${dateString}T00:00:00.000Z`);
}
//validate date ranges for academic term fields. If any start date is after its corresponding end date, throw an error with code 'INVALID_DATE_RANGE'.
//make sure start <= end
function validateDateRange(startDate, endDate, fieldName) {
    if (startDate > endDate) {
        const error = new Error(`${fieldName} start date cannot be after its end date.`);
        error.code = 'INVALID_DATE_RANGE';
        throw error;
    }
}

//validate all pairs of start and end dates for an academic term.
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

//create a new academic term in the database. Validate the date ranges before saving.
export async function createAcademicTerm(data) { //validated API data
    const termData = convertDateFields(data); //convert calendar strings into Mongo Dates
    validateAcademicTermDates(termData); //check business consistency
    return AcademicTerm.create(termData); //save to database
}

//update an existing academic term in the database. Validate the date ranges before saving.
export async function updateAcademicTerm(termId, updates) {
    const academicTerm = await AcademicTerm.findById(termId);
    if (!academicTerm) { //check if the academic term exists before proceeding with the update
        return null;
    }

    const convertedUpdates = convertDateFields(updates);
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
    Object.assign(academicTerm, convertedUpdates); //copies only the submitted update fields onto the existing document.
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
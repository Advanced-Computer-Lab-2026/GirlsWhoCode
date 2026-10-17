import PDFDocument from 'pdfkit';

const value = (input) => input === null || input === undefined || input === '' ? 'Not available' : String(input);
const formatTime = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
// Same stored weekday convention as CourseOffering and Team Rules: Monday=1.
const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function studentSchedulePdf(schedule) {
    return new Promise((resolve, reject) => {
        const document = new PDFDocument({ size: 'A4', margin: 48, bufferPages: true });
        const chunks = [];
        document.on('data', (chunk) => chunks.push(chunk));
        document.on('error', reject);
        document.on('end', () => resolve(Buffer.concat(chunks)));

        document.fontSize(20).text('Weekly student schedule');
        document.moveDown().fontSize(11);
        document.text(`Student number: ${value(schedule.studentNumber)}`);
        document.text(`Academic term: ${schedule.academicYear && schedule.season
            ? `${schedule.academicYear} · ${schedule.season}`
            : value(schedule.termId)}`);
        document.text(`Schedule status: ${value(schedule.state)}`);
        document.moveDown().fontSize(13).text('Days off');
        document.fontSize(10).text(schedule.daysOff.length
            ? schedule.daysOff.map((day) => weekdays[day - 1] ?? `Day ${day}`).join(', ')
            : 'No days off');

        document.moveDown().fontSize(13).text('Courses');
        if (!schedule.courses.length) {
            document.fontSize(10).text('No courses are assigned.');
        }
        for (const course of schedule.courses) {
            document.moveDown(0.7).fontSize(11).text(`${value(course.courseCode)} — ${value(course.courseName)}`);
            document.fontSize(9).text(`Credit hours: ${value(course.creditHours)}`);
            for (const slot of course.slots) {
                const weekday = weekdays[slot.day - 1] ?? `Day ${slot.day}`;
                document.text(`${weekday}, ${formatTime(slot.startMinute)}–${formatTime(slot.endMinute)} | ${value(slot.type)} | Group ${value(slot.groupNumber)} | ${value(slot.room)}`);
            }
        }

        document.end();
    });
}

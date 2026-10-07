import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import PDFDocument from 'pdfkit';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const defaultFontPath = join(__dirname, '../../assets/fonts/Amiri-Regular.ttf');

const labels = { WINTER: 'Winter', SPRING: 'Spring', SUMMER: 'Summer', FIRST_MAKEUP: 'First makeup', SECOND_MAKEUP: 'Second makeup' };
const sanitize = (str) => String(str).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
const value = (input) => input === null || input === undefined || input === '' ? 'Not available' : sanitize(input);

export function transcriptPdf(transcript, options = {}) {
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({ size: 'A4', margin: 48, bufferPages: true });
        const fontPath = options.fontPath || process.env.TRANSCRIPT_PDF_FONT_PATH || (fs.existsSync(defaultFontPath) ? defaultFontPath : null);
        if (fontPath && fs.existsSync(fontPath)) {
            doc.font(fontPath);
        }
        const chunks = [];
        doc.on('data', (chunk) => chunks.push(chunk));
        doc.on('error', reject);
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.fontSize(20).text('Academic transcript');
        doc.moveDown().fontSize(11);
        for (const [label, field] of [['Student', 'fullName'], ['Student number', 'studentNumber'], ['Email', 'gucEmail'], ['Major', 'major'], ['Academic year', 'academicYear'], ['GPA', 'gpa'], ['Completed hours', 'completedHours']]) {
            doc.text(`${label}: ${value(transcript[field])}`);
        }
        for (const [bucket, label] of Object.entries(labels)) {
            const rows = transcript.results[bucket] ?? [];
            if (!rows.length) continue;
            doc.moveDown().fontSize(14).text(label, { keepWithNext: true });
            doc.fontSize(10);
            for (const row of rows) {
                doc.moveDown(0.5).text(`${value(row.courseCode)} - ${value(row.name)}`);
                doc.text(`Credits: ${value(row.creditHours)} | Grade: ${value(row.grade)} | Result: ${value(row.status)}`);
            }
        }
        const { count } = doc.bufferedPageRange();
        for (let page = 0; page < count; page += 1) {
            doc.switchToPage(page);
            doc.fontSize(8).text(`${value(transcript.studentNumber)} | ${value(transcript.academicYear)} | Page ${page + 1} of ${count}`, 48, 810, { lineBreak: false });
        }
        doc.end();
    });
}

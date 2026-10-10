import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import PDFDocument from 'pdfkit';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const defaultFontPath = join(__dirname, '../../assets/fonts/Amiri-Regular.ttf');

const labels = {
    WINTER: 'Winter Semester',
    SPRING: 'Spring Semester',
    SUMMER: 'Summer Session',
    FIRST_MAKEUP: 'First Makeup Examination',
    SECOND_MAKEUP: 'Second Makeup Examination',
};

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

        const tableX = 48;
        const tableWidth = 500;
        const pageBottom = 750;

        // Title
        doc.fillColor('#0f172a').fontSize(20).text('Academic Transcript', tableX, 48);
        doc.moveDown(0.4);

        // Student Metadata Card
        let currentY = doc.y + 4;
        doc.rect(tableX, currentY, tableWidth, 68).fillAndStroke('#f8fafc', '#e2e8f0');

        doc.fillColor('#0f172a').fontSize(9);
        const col1X = tableX + 16;
        const col2X = tableX + 260;

        doc.text(`Student: ${value(transcript.fullName)}`, col1X, currentY + 12);
        doc.text(`Student Number: ${value(transcript.studentNumber)}`, col1X, currentY + 28);
        doc.text(`Email: ${value(transcript.gucEmail)}`, col1X, currentY + 44);

        doc.text(`Major: ${value(transcript.major)}`, col2X, currentY + 12);
        doc.text(`Academic Year: ${value(transcript.academicYear)}`, col2X, currentY + 28);
        doc.text(`GPA: ${value(transcript.gpa)}   |   Completed Hours: ${value(transcript.completedHours)} Cr`, col2X, currentY + 44);

        currentY += 84;

        function drawTableHeader(y) {
            doc.rect(tableX, y, tableWidth, 22).fillAndStroke('#f1f5f9', '#cbd5e1');
            doc.fillColor('#334155').fontSize(9);
            doc.text('Course Code', tableX + 6, y + 6, { width: 80 });
            doc.text('Course Title', tableX + 90, y + 6, { width: 220 });
            doc.text('Credits', tableX + 315, y + 6, { width: 45, align: 'center' });
            doc.text('Grade', tableX + 365, y + 6, { width: 45, align: 'center' });
            doc.text('Result', tableX + 415, y + 6, { width: 80, align: 'center' });
            return y + 22;
        }

        for (const [bucket, sectionTitle] of Object.entries(labels)) {
            const rows = transcript.results[bucket] ?? [];
            if (!rows.length) continue;

            if (currentY > pageBottom - 60) {
                doc.addPage();
                currentY = 48;
            }

            doc.fillColor('#0f172a').fontSize(13).text(sectionTitle, tableX, currentY);
            currentY += 20;

            currentY = drawTableHeader(currentY);

            for (let i = 0; i < rows.length; i += 1) {
                const row = rows[i];
                const titleText = value(row.name);
                const titleHeight = doc.heightOfString(titleText, { width: 220 });
                const rowHeight = Math.max(20, titleHeight + 8);

                if (currentY + rowHeight > pageBottom) {
                    doc.addPage();
                    currentY = 48;
                    currentY = drawTableHeader(currentY);
                }

                if (i % 2 === 1) {
                    doc.rect(tableX, currentY, tableWidth, rowHeight).fill('#f8fafc');
                }

                doc.fillColor('#0f172a').fontSize(9);
                doc.text(value(row.courseCode), tableX + 6, currentY + 5, { width: 80 });
                doc.text(titleText, tableX + 90, currentY + 5, { width: 220 });
                doc.text(value(row.creditHours), tableX + 315, currentY + 5, { width: 45, align: 'center' });
                doc.text(value(row.grade), tableX + 365, currentY + 5, { width: 45, align: 'center' });
                doc.text(value(row.status), tableX + 415, currentY + 5, { width: 80, align: 'center' });

                doc.moveTo(tableX, currentY + rowHeight).lineTo(tableX + tableWidth, currentY + rowHeight).lineWidth(0.5).strokeColor('#e2e8f0').stroke();
                currentY += rowHeight;
            }

            currentY += 16;
        }

        const { count } = doc.bufferedPageRange();
        for (let page = 0; page < count; page += 1) {
            doc.switchToPage(page);
            doc.fillColor('#64748b').fontSize(8).text(
                `${value(transcript.studentNumber)} | ${value(transcript.academicYear)} | Page ${page + 1} of ${count}`,
                tableX,
                810,
                { lineBreak: false }
            );
        }

        doc.end();
    });
}

/**
 * Publishes the GUC Futures starter catalogue from public, official GUC sources.
 * It is intentionally idempotent: rerunning it refreshes these curated records
 * without touching student evidence, preferences, tracking, or non-GUC entries.
 *
 * Run from /server: node --env-file=.env src/scripts/seedGucFuturesOfficialCatalog.js
 */
import mongoose from 'mongoose';
import 'dotenv/config';
import { User } from '../models/User.js';
import { FutureCompetency } from '../models/FutureCompetency.js';
import { FuturePathway } from '../models/FuturePathway.js';
import { FutureOpportunity } from '../models/FutureOpportunity.js';

const sources = {
  scad: 'https://jobfair.guc.edu.eg/en/students-page',
  scadAbout: 'https://jobfair.guc.edu.eg/en/about-scad',
  exchange: 'https://www.guc.edu.eg/en/facilities_services/exchange_programs.aspx',
  berlinExchange: 'https://guc.edu.eg/en/featured_items/berlin_semester_abroad_program/semester_exchange_program.aspx',
  partners: 'https://www.guc.edu.eg/en/about_guc/patron_universities_partners.aspx',
};

const competencies = [
  ['CAREER_READINESS', 'Career readiness', 'Prepare for internships, graduate roles, and career-development activities.', 'Professional development'],
  ['CV_PORTFOLIO', 'CV and portfolio development', 'Present academic work, projects, and experience clearly for an application.', 'Professional development'],
  ['INTERVIEW_PREPARATION', 'Interview preparation', 'Prepare for technical and HR interview situations.', 'Professional development'],
  ['NETWORKING', 'Professional networking', 'Build purposeful connections with employers, alumni, and academic partners.', 'Professional development'],
  ['INDUSTRIAL_EXPERIENCE', 'Industrial experience', 'Apply academic learning through an internship, industry visit, or work-based experience.', 'Experiential learning'],
  ['INTERNATIONAL_EXPOSURE', 'International exposure', 'Develop academic and professional awareness through international study, research, or internship experiences.', 'Global engagement'],
  ['GERMAN_LANGUAGE', 'German language development', 'Develop German language confidence for study, research, and professional contexts.', 'Global engagement'],
  ['RESEARCH_EXPERIENCE', 'Research experience', 'Develop a foundation for research activity and thesis work.', 'Academic development'],
  ['POSTGRADUATE_PREPARATION', 'Postgraduate preparation', 'Explore postgraduate study routes, scholarship information, and application preparation.', 'Academic development'],
];

const pathways = [
  {
    title: 'GUC Career Launch', category: 'CAREER',
    summary: 'Use GUC SCAD services to prepare for internships and graduate roles through the SCAD Career Portal, career coaching, CV and portfolio review, mock interviews, workshops, and employer events.',
    competencyKeys: ['CAREER_READINESS', 'CV_PORTFOLIO', 'INTERVIEW_PREPARATION', 'NETWORKING', 'INDUSTRIAL_EXPERIENCE'],
    suggestedExperiences: ['Keep a current CV and portfolio.', 'Track official SCAD opportunities.', 'Attend career-development activities.'],
    futureRoutes: ['GUC SCAD Career Portal', 'GUC Annual Internship & Employment Fair', 'GUC Startup Career Fair'],
  },
  {
    title: 'Germany Exchange & International Exposure', category: 'EXPLORATION',
    summary: 'Explore GUC’s Germany-facing study visits, internships, language courses, orientation trips, and partner-university routes. Availability and selection are announced by GUC.',
    competencyKeys: ['INTERNATIONAL_EXPOSURE', 'GERMAN_LANGUAGE', 'NETWORKING'],
    suggestedExperiences: ['Follow official GUC exchange announcements.', 'Build language and international experience.', 'Review partner-university requirements.'],
    futureRoutes: ['Study visits', 'Internships abroad', 'Language courses', 'Partner-university orientation'],
  },
  {
    title: 'Research & Bachelor Thesis in Germany', category: 'RESEARCH',
    summary: 'High-ranked GUC students may explore official routes for research exposure and bachelor-thesis work in Germany through GUC’s international and partner-university connections.',
    competencyKeys: ['RESEARCH_EXPERIENCE', 'INTERNATIONAL_EXPOSURE', 'GERMAN_LANGUAGE'],
    suggestedExperiences: ['Build a strong academic record.', 'Discuss thesis interests with academic staff.', 'Follow GUC selection announcements.'],
    futureRoutes: ['Bachelor thesis in Germany', 'Research exposure', 'Partner-university collaboration'],
  },
  {
    title: 'Postgraduate Studies & Scholarships', category: 'POSTGRADUATE',
    summary: 'Use GUC SCAD postgraduate announcements, scholarship guidance, and sessions to explore Master’s and PhD directions. Always confirm current entry requirements with the official provider.',
    competencyKeys: ['POSTGRADUATE_PREPARATION', 'RESEARCH_EXPERIENCE', 'CAREER_READINESS'],
    suggestedExperiences: ['Identify research and specialization interests.', 'Attend postgraduate information sessions.', 'Track scholarship guidance and official provider requirements.'],
    futureRoutes: ['Master’s preparation', 'PhD exploration', 'Scholarship guidance'],
  },
  {
    title: 'Startup & Entrepreneurship Exploration', category: 'ENTREPRENEURSHIP',
    summary: 'Explore GUC’s Startup Career Fair and innovation-facing employer activities to meet entrepreneurial firms, build professional networks, and discover startup career directions.',
    competencyKeys: ['NETWORKING', 'CAREER_READINESS', 'INDUSTRIAL_EXPERIENCE'],
    suggestedExperiences: ['Attend startup-focused career activities.', 'Develop a project portfolio.', 'Connect with founders and employers through official GUC events.'],
    futureRoutes: ['GUC Startup Career Fair', 'Competitions and hackathons', 'Employer workshops'],
  },
];

const opportunities = [
  {
    title: 'SCAD Career Portal: Jobs & Internships', type: 'INTERNSHIP', country: 'Egypt', city: 'Cairo',
    summary: 'GUC SCAD’s official portal for ongoing jobs and internship postings for GUC students. Sign in with your GUC student email and confirm each listing’s current employer requirements on the portal.',
    sourceUrl: sources.scad, gucRelationship: 'GUC_OWNED',
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], languageRequirement: 'Use an active GUC student email to access the SCAD Career Portal.' },
  },
  {
    title: 'GUC Exchange Programmes: Study, Internship & Language Routes', type: 'EXCHANGE', country: 'Germany', city: null,
    summary: 'GUC’s official exchange programme information covers study visits, international internships, language courses, partner-university orientation, and research exposure. Open the official page for current announcements and selection details.',
    sourceUrl: sources.exchange, gucRelationship: 'GUC_OWNED',
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], languageRequirement: 'Confirm the current GUC selection, travel, and language conditions on the official announcement.' },
  },
  {
    title: 'GUC Berlin Semester Exchange', type: 'EXCHANGE', country: 'Germany', city: 'Berlin',
    summary: 'An official GUC semester-abroad route in Berlin. The published programme page states that participating students must meet GUC’s travel, academic-standing, registration, and payment conditions.',
    sourceUrl: sources.berlinExchange, gucRelationship: 'GUC_OWNED',
    eligibilityRules: { studentTypes: ['NORMAL'], languageRequirement: 'Confirm the current GUC travel, academic-standing, registration, visa, and payment conditions before applying.' },
  },
  {
    title: 'Bachelor Thesis in Germany', type: 'RESEARCH', country: 'Germany', city: null,
    summary: 'GUC publishes that high-ranked students can be facilitated to complete bachelor-thesis work in Germany through the university’s German educational and partner-university connections.',
    sourceUrl: sources.exchange, gucRelationship: 'GUC_PARTNER',
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], languageRequirement: 'Confirm the current GUC academic-ranking, supervisor, partner-university, and selection conditions.' },
  },
  {
    title: 'SCAD Postgraduate Announcements & Scholarship Guidance', type: 'MASTERS', country: 'Egypt', city: 'Cairo',
    summary: 'GUC SCAD offers postgraduate announcements, scholarship guidance, and information sessions. This listing directs students to the official source; it is not an admission or scholarship offer itself.',
    sourceUrl: sources.scadAbout, gucRelationship: 'GUC_OWNED',
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], languageRequirement: 'Confirm each programme or scholarship’s current provider requirements before applying.' },
  },
  // These booklet entries are retained in the administrator catalogue as
  // historical, source-backed examples. Their printed deadlines have passed,
  // so they are deliberately archived and never shown to students as live.
  {
    title: 'Aman Holding: Summer Internship 2026', type: 'INTERNSHIP', country: 'Egypt', city: 'Maadi, Cairo', status: 'ARCHIVED',
    summary: 'Official Summer Internship Booklet 2026 listing: a paid, hybrid, four-week internship across Tech, Data, AI, Marketing, HR, Product Management, Finance, Accounting, and Business Development. The booklet lists all majors and semesters 2–5.',
    sourceUrl: 'https://aman.eg/en/home/', gucRelationship: 'OFFICIALLY_VERIFIED', applicationDeadline: new Date('2026-06-02'), expiresAt: new Date('2026-06-03'), estimatedWeeklyHours: 8,
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 2, maximumSemester: 5 },
  },
  {
    title: 'AlKarma Developments: Architecture Internship 2026', type: 'INTERNSHIP', country: 'Egypt', city: 'Sheikh Zayed', status: 'ARCHIVED',
    summary: 'Official Summer Internship Booklet 2026 listing: a paid, four-week, full-time Architecture internship for Engineering and Management Sciences students in semesters 2–4.',
    sourceUrl: 'https://alkarmadevelopments.com/', gucRelationship: 'OFFICIALLY_VERIFIED', applicationDeadline: new Date('2026-05-30'), expiresAt: new Date('2026-05-31'), estimatedWeeklyHours: 40,
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 2, maximumSemester: 4, eligibleMajors: ['EMS'] },
  },
  {
    title: 'Aly Arafa: Product Design Internship 2026', type: 'INTERNSHIP', country: 'Egypt', city: 'Industrial region, 3rd settlement', status: 'ARCHIVED',
    summary: 'Official Summer Internship Booklet 2026 listing: a paid, two-week, full-time product-design internship for Applied Arts students in semesters 4–5. The listing requested design software proficiency and design or engineering-program enrollment.',
    sourceUrl: 'https://alyarafa.com/', gucRelationship: 'OFFICIALLY_VERIFIED', applicationDeadline: new Date('2026-06-01'), expiresAt: new Date('2026-06-02'), estimatedWeeklyHours: 35,
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 4, maximumSemester: 5, eligibleMajors: ['AA'] },
  },
];

async function run() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is required. Run from /server with --env-file=.env.');
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false });
  const administrator = await User.findOne({ role: 'ADMINISTRATOR' }).select('_id').lean();
  if (!administrator) throw new Error('No administrator account exists; seed the application users first.');
  const now = new Date();

  for (const [key, label, description, category] of competencies) {
    await FutureCompetency.updateOne({ key }, { $set: { label, description, category, retiredAt: null } }, { upsert: true });
  }
  const pathwayByTitle = new Map();
  for (const pathway of pathways) {
    const doc = await FuturePathway.findOneAndUpdate(
      { title: pathway.title },
      { $set: { ...pathway, status: 'PUBLISHED', publishedAt: now, createdByUserId: administrator._id } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    ).lean();
    pathwayByTitle.set(pathway.title, doc._id);
  }
  const routes = {
    'SCAD Career Portal: Jobs & Internships': ['GUC Career Launch'],
    'GUC Exchange Programmes: Study, Internship & Language Routes': ['Germany Exchange & International Exposure'],
    'GUC Berlin Semester Exchange': ['Germany Exchange & International Exposure'],
    'Bachelor Thesis in Germany': ['Research & Bachelor Thesis in Germany'],
    'SCAD Postgraduate Announcements & Scholarship Guidance': ['Postgraduate Studies & Scholarships'],
    'Aman Holding: Summer Internship 2026': ['GUC Career Launch'],
    'AlKarma Developments: Architecture Internship 2026': ['GUC Career Launch'],
    'Aly Arafa: Product Design Internship 2026': ['Startup & Entrepreneurship Exploration'],
  };
  for (const opportunity of opportunities) {
    const pathwayIds = routes[opportunity.title].map((title) => pathwayByTitle.get(title));
    await FutureOpportunity.updateOne(
      { title: opportunity.title },
      { $set: { ...opportunity, pathwayIds, status: opportunity.status ?? 'PUBLISHED', publishedAt: opportunity.status === 'ARCHIVED' ? null : now, lastVerifiedAt: now, lastVerifiedByUserId: administrator._id, createdByUserId: administrator._id } },
      { upsert: true, setDefaultsOnInsert: true },
    );
  }
  console.log(JSON.stringify({ competencies: competencies.length, pathways: pathways.length, opportunities: opportunities.length, verifiedAt: now.toISOString() }));
}

run().finally(() => mongoose.disconnect());

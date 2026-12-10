/**
 * Publishes the GUC Futures catalogue from official GUC, SCAD, GUC Berlin/Ulm
 * Winter 2027 Workshop emails, German partner universities, and DAAD/EU sources.
 *
 * Idempotent: rerunning refreshes curated records without touching student
 * evidence, preferences, tracking, or admin-imported entries.
 *
 * Run from /server: node --env-file=.env src/scripts/seedGucFuturesOfficialCatalog.js
 */
import dns from 'node:dns';
import mongoose from 'mongoose';
import 'dotenv/config';
import { User } from '../models/User.js';
import { Course } from '../models/Course.js';
import { FutureCompetency } from '../models/FutureCompetency.js';
import { FuturePathway } from '../models/FuturePathway.js';
import { FutureOpportunity } from '../models/FutureOpportunity.js';
import { CourseCompetencyMap } from '../models/CourseCompetencyMap.js';

dns.setServers(['8.8.8.8', '1.1.1.1']);

const sources = {
  scad: 'https://jobfair.guc.edu.eg/en/students-page',
  scadAbout: 'https://jobfair.guc.edu.eg/en/about-scad',
  exchange: 'https://www.guc.edu.eg/en/facilities_services/exchange_programs.aspx',
  berlinExchange: 'https://guc.edu.eg/en/featured_items/berlin_semester_abroad_program/semester_exchange_program.aspx',
  partners: 'https://www.guc.edu.eg/en/about_guc/patron_universities_partners.aspx',
  gucPostgrad: 'https://www.guc.edu.eg/en/academic_programs/faculties/postgraduate_general_information.aspx',
  gucHome: 'https://www.guc.edu.eg/',
  daadEgypt: 'https://www.daad-egypt.org/en/',
  daadScholarships: 'https://www.daad.de/en/studying-and-preparing-in-germany/scholarships/daad-scholarships/',
  daadPrograms: 'https://www.daad.de/en/studying-and-preparing-in-germany/find-programme/',
  daadRise: 'https://www.daad.de/rise/en/rise-germany/',
  erasmusMundus: 'https://www.eacea.ec.europa.eu/scholarships/erasmus-mundus-catalogue_en',
  bwStipendium: 'https://www.bw-stipendium.de/en/',
  uniStuttgart: 'https://www.uni-stuttgart.de/en/',
  fraunhoferHhi: 'https://www.hhi.fraunhofer.de/en.html',
  icpc: 'https://icpc.global/',
  ieeeRas: 'https://www.ieee-ras.org/',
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
  ['SOFTWARE_ENGINEERING', 'Software engineering & development', 'Design, build, test, and maintain software, web, and mobile applications.', 'Technical'],
  ['AI_DATA', 'AI, data & analytics', 'Analyze data, build models, and apply statistical or machine-learning foundations.', 'Technical'],
  ['UI_UX_DESIGN', 'UI/UX & product design', 'Design user interfaces, wireframes, prototypes, and digital product experiences.', 'Technical'],
  ['CYBERSECURITY', 'Cybersecurity & IT audit', 'Assess systems for security risks, IT controls, and resilience.', 'Technical'],
  ['CLOUD_DEVOPS', 'Cloud, networks & DevOps', 'Operate networked systems, Linux environments, cloud infrastructure, and CI/CD pipelines.', 'Technical'],
];

const pathways = [
  // ── 1. CAREERS (6 pathways — Hot Chocolate) ─────────────────────────────────
  {
    title: 'AI & Data Career', category: 'CAREER',
    summary: 'Build toward data science, analytics, machine learning, and AI engineering through GUC coursework, data portfolios, and SCAD tech internships.',
    competencyKeys: ['AI_DATA', 'SOFTWARE_ENGINEERING', 'CV_PORTFOLIO', 'CAREER_READINESS'],
    suggestedExperiences: ['Build small ML, analytics, or dashboard portfolio projects.', 'Apply to Data & AI internships in the SCAD booklet.', 'Take AI, data-mining, or machine-learning electives.'],
    futureRoutes: ['Data Analyst / BI Analyst', 'Data Engineer / Analytics Engineer', 'Machine Learning or AI Engineer'],
  },
  {
    title: 'Software Engineering & Backend Systems', category: 'CAREER',
    summary: 'Design, build, test, and scale full-stack, mobile, and backend software products for Egyptian and global engineering teams.',
    competencyKeys: ['SOFTWARE_ENGINEERING', 'CLOUD_DEVOPS', 'CV_PORTFOLIO', 'INTERVIEW_PREPARATION'],
    suggestedExperiences: ['Ship end-to-end web or mobile projects on GitHub.', 'Practice algorithms and system design (ECPC / mock interviews).', 'Complete an 8-week SCAD software engineering internship.'],
    futureRoutes: ['Full-Stack / Backend Software Engineer', 'Mobile App Developer (Flutter / React Native)', 'QA & Test Automation Engineer'],
  },
  {
    title: 'Cybersecurity & Cloud Engineering', category: 'CAREER',
    summary: 'Specialize in network security, IT controls, Linux/cloud infrastructure, and resilient DevOps pipelines for enterprise and FinTech systems.',
    competencyKeys: ['CYBERSECURITY', 'CLOUD_DEVOPS', 'SOFTWARE_ENGINEERING', 'INDUSTRIAL_EXPERIENCE'],
    suggestedExperiences: ['Practice hands-on Linux, networking, and cloud labs.', 'Explore cybersecurity and IT-audit internships through SCAD.', 'Build security or DevOps automation case studies.'],
    futureRoutes: ['Cybersecurity / SOC Analyst', 'Cloud & DevOps Engineer', 'IT Risk & Security Auditor'],
  },
  {
    title: 'UI/UX & Digital Product Design', category: 'CAREER',
    summary: 'Craft intuitive interfaces, user research studies, interactive prototypes, and digital product experiences alongside engineering teams.',
    competencyKeys: ['UI_UX_DESIGN', 'CV_PORTFOLIO', 'NETWORKING', 'CAREER_READINESS'],
    suggestedExperiences: ['Publish 2–3 end-to-end UX case studies in a design portfolio.', 'Apply for UI/UX and Product Operations SCAD internships.', 'Collaborate with developers on real student or hackathon products.'],
    futureRoutes: ['UI/UX Designer', 'Product Designer', 'Product Operations / Associate PM'],
  },
  {
    title: 'Embedded Systems, Robotics & IoT Career', category: 'CAREER',
    summary: 'Bridge hardware and software across embedded C/C++, automotive electronics, connected IoT devices, and autonomous robotics engineering.',
    competencyKeys: ['SOFTWARE_ENGINEERING', 'INDUSTRIAL_EXPERIENCE', 'CLOUD_DEVOPS', 'INTERVIEW_PREPARATION'],
    suggestedExperiences: ['Build microcontroller, ROS, or IoT sensor prototypes.', 'Join IEEE RAS Robotics challenges or GUC Germany MAGIC workshops.', 'Target automotive and embedded-software internships in Egypt and Germany.'],
    futureRoutes: ['Embedded Software Engineer (Automotive / IoT)', 'Robotics & Control Systems Engineer', 'Firmware & Hardware-in-the-Loop Engineer'],
  },
  {
    title: 'GUC Career Launch', category: 'CAREER',
    summary: 'Use GUC SCAD services to prepare for internships and graduate roles through the SCAD Career Portal, career coaching, CV and portfolio review, mock interviews, workshops, and employer events.',
    competencyKeys: ['CAREER_READINESS', 'CV_PORTFOLIO', 'INTERVIEW_PREPARATION', 'NETWORKING', 'INDUSTRIAL_EXPERIENCE', 'SOFTWARE_ENGINEERING'],
    suggestedExperiences: ['Keep a current CV and portfolio.', 'Track official SCAD opportunities.', 'Attend career-development activities.'],
    futureRoutes: ['GUC SCAD Career Portal', 'GUC Annual Internship & Employment Fair', 'GUC Startup Career Fair'],
  },

  // ── 2. STARTUP & ENTREPRENEURSHIP (6 pathways — Hot Matcha) ─────────────────
  {
    title: 'Startup & Entrepreneurship Exploration', category: 'ENTREPRENEURSHIP',
    summary: 'Explore GUC’s Startup Career Fair, hackathons, and innovation-facing employer activities to meet entrepreneurial firms, build professional networks, and ship portfolio projects.',
    competencyKeys: ['NETWORKING', 'CAREER_READINESS', 'INDUSTRIAL_EXPERIENCE', 'UI_UX_DESIGN', 'CLOUD_DEVOPS'],
    suggestedExperiences: ['Attend startup-focused career activities.', 'Develop a project portfolio.', 'Compete in ECPC and AI/Robotics hackathons.'],
    futureRoutes: ['GUC Startup Career Fair', 'ECPC & AI Hackathons', 'Early-stage startup internships'],
  },
  {
    title: 'Product & Venture Building', category: 'ENTREPRENEURSHIP',
    summary: 'Go from idea to working MVP by combining user discovery, rapid prototyping, full-stack shipping, and early customer validation.',
    competencyKeys: ['UI_UX_DESIGN', 'SOFTWARE_ENGINEERING', 'NETWORKING', 'CV_PORTFOLIO'],
    suggestedExperiences: ['Ship a small live MVP with real student users.', 'Join university pitch competitions or student incubators.', 'Shadow founders or product leads at a startup internship.'],
    futureRoutes: ['Technical Founder / Co-founder', 'Founding Engineer', 'Associate Product Manager'],
  },
  {
    title: 'FinTech, Growth & Tech Consulting', category: 'ENTREPRENEURSHIP',
    summary: 'Bridge technology, data, and business strategy across Egypt’s growing FinTech, venture, and digital-transformation ecosystem.',
    competencyKeys: ['AI_DATA', 'CAREER_READINESS', 'NETWORKING', 'INDUSTRIAL_EXPERIENCE'],
    suggestedExperiences: ['Build business-analytics or product-metrics case studies.', 'Apply to FinTech & business-tech SCAD internships.', 'Network at GUC employer panels and founder talks.'],
    futureRoutes: ['FinTech Product / Growth Analyst', 'Technology & Strategy Consultant', 'Venture Operations Intern'],
  },
  {
    title: 'Social Impact & Sustainability Ventures', category: 'ENTREPRENEURSHIP',
    summary: 'Design mission-driven startups in CleanTech, EdTech, HealthTech, and community impact aligned with UN Sustainable Development Goals.',
    competencyKeys: ['NETWORKING', 'UI_UX_DESIGN', 'CAREER_READINESS', 'INTERNATIONAL_EXPOSURE'],
    suggestedExperiences: ['Join student social-enterprise tracks (Enactus, Hult Prize, EdTech builds).', 'Validate a local campus or community problem with real interviews.', 'Explore impact-focused startup internships like EdTech and GreenTech teams.'],
    futureRoutes: ['Social Enterprise Founder', 'EdTech / HealthTech Product Builder', 'Sustainability & Impact Analyst'],
  },
  {
    title: 'Tech Freelancing & Indie Studio Building', category: 'ENTREPRENEURSHIP',
    summary: 'Build independent software, design, or creative-tech income streams through scoped client delivery, micro-SaaS products, and remote portfolios.',
    competencyKeys: ['CV_PORTFOLIO', 'SOFTWARE_ENGINEERING', 'UI_UX_DESIGN', 'CAREER_READINESS'],
    suggestedExperiences: ['Publish a clean personal portfolio with 3 shipped projects and clear outcomes.', 'Learn scoping, client communication, and versioned delivery workflows.', 'Launch a small indie tool, template, or mobile utility with real users.'],
    futureRoutes: ['Independent Software / UI-UX Consultant', 'Indie SaaS / Micro-Product Maker', 'Boutique Creative-Tech Studio Co-founder'],
  },
  {
    title: 'Startup Funding, Pitching & Incubators', category: 'ENTREPRENEURSHIP',
    summary: 'Learn how student teams prepare investor-ready pitch decks, unit economics, and accelerator applications for Egyptian and European incubators.',
    competencyKeys: ['NETWORKING', 'CAREER_READINESS', 'INTERVIEW_PREPARATION', 'CV_PORTFOLIO'],
    suggestedExperiences: ['Build a crisp 10-slide problem/solution/traction pitch deck.', 'Attend GUC Startup Career Fair founder sessions and local demo days.', 'Explore student pre-incubation programs (TIEC, Flat6Labs, German startup hubs).'],
    futureRoutes: ['Pre-Seed Incubator / Accelerator Team', 'Venture Capital & Startup Analyst', 'Innovation Hub / Startup Operations Lead'],
  },

  // ── 3. GERMANY & EXCHANGE (6 pathways — Iced Matcha) ────────────────────────
  {
    title: 'Germany Exchange & International Exposure', category: 'EXPLORATION',
    summary: 'Explore GUC’s Germany-facing winter workshops, Berlin semester abroad, Ulm/Stuttgart study visits, and partner-university routes. Availability and selection are announced by GUC.',
    competencyKeys: ['INTERNATIONAL_EXPOSURE', 'GERMAN_LANGUAGE', 'NETWORKING'],
    suggestedExperiences: ['Follow official GUC Berlin & Ulm trip announcements.', 'Build language and international experience.', 'Review partner-university requirements.'],
    futureRoutes: ['Winter Workshops in Berlin & Ulm', 'GUC Berlin Semester Abroad', 'Ulm & Stuttgart Study Visits'],
  },
  {
    title: 'GUC Berlin & Ulm Winter Workshops', category: 'EXPLORATION',
    summary: 'Prepare for short-term hands-on workshops at GUC Berlin and partner German campuses covering Agentic AI, Digital Twins, Robotics, and Automation.',
    competencyKeys: ['INTERNATIONAL_EXPOSURE', 'GERMAN_LANGUAGE', 'NETWORKING', 'CAREER_READINESS'],
    suggestedExperiences: ['Review Winter 2027 GUC Berlin & Ulm workshop calls early.', 'Prepare visa documents and motivation statements ahead of deadlines.', 'Connect with past GUC Berlin exchange students.'],
    futureRoutes: ['GUC Berlin Winter Workshops', 'Ulm & Stuttgart Study Visits', 'Short-term European academic schools'],
  },
  {
    title: 'European Mobility & German Career Prep', category: 'EXPLORATION',
    summary: 'Build the German language skills, European CV format, and cross-cultural readiness needed for internships or graduate roles in Germany and Europe.',
    competencyKeys: ['GERMAN_LANGUAGE', 'INTERNATIONAL_EXPOSURE', 'CV_PORTFOLIO', 'INDUSTRIAL_EXPERIENCE'],
    suggestedExperiences: ['Progress through German language levels (A2 → B1/B2).', 'Format a German/European-style CV (Lebenslauf).', 'Explore DAAD and Baden-Württemberg mobility grants.'],
    futureRoutes: ['Working-student (Werkstudent) roles in Germany', 'German industry internships', 'Baden-Württemberg-STIPENDIUM mobility'],
  },
  {
    title: 'GUC Berlin Full Semester Abroad', category: 'EXPLORATION',
    summary: 'Plan a full 16-week credit-bearing ECTS academic semester at the GUC Berlin campus alongside German and international faculty.',
    competencyKeys: ['INTERNATIONAL_EXPOSURE', 'GERMAN_LANGUAGE', 'CAREER_READINESS'],
    suggestedExperiences: ['Verify faculty course equivalency for your target semester in Berlin.', 'Keep good academic standing and track GUC Portal reservation windows.', 'Budget for Berlin living, travel, and visa timelines 4–6 months ahead.'],
    futureRoutes: ['GUC Berlin Semester Abroad (ECTS)', 'Berlin Tech & Startup Ecosystem Visits', 'German Graduate & Industry Networking'],
  },
  {
    title: 'Patron University Exchange (Ulm & Stuttgart)', category: 'EXPLORATION',
    summary: 'Apply for a bilateral credit-transferable exchange semester at GUC’s founding patron universities — Ulm University and University of Stuttgart.',
    competencyKeys: ['INTERNATIONAL_EXPOSURE', 'GERMAN_LANGUAGE', 'RESEARCH_EXPERIENCE', 'NETWORKING'],
    suggestedExperiences: ['Check Ulm & Stuttgart English/German module catalogs against your GUC study plan.', 'Prepare a learning agreement and faculty nomination with the International Office.', 'Check Baden-Württemberg-STIPENDIUM funding eligibility for patron stays.'],
    futureRoutes: ['Ulm University Semester Exchange', 'University of Stuttgart Semester Exchange', 'Future Bachelor Thesis Co-Supervision'],
  },
  {
    title: 'Erasmus+ & European Summer Schools', category: 'EXPLORATION',
    summary: 'Explore funded Erasmus+ partner mobility (TU Berlin, Mannheim, Tübingen) and specialized European summer schools across tech, design, and business.',
    competencyKeys: ['INTERNATIONAL_EXPOSURE', 'NETWORKING', 'CV_PORTFOLIO'],
    suggestedExperiences: ['Monitor GUC International Office Erasmus+ nomination calls each year.', 'Prepare a focused motivation letter and English/German language certificates.', 'Compare summer school ECTS transferability with your faculty advisor.'],
    futureRoutes: ['Erasmus+ Partner Semester (TU Berlin / Mannheim / Tübingen)', 'European Tech & Design Summer Schools', 'Cross-Cultural Academic Portfolio'],
  },

  // ── 4. RESEARCH & THESIS (6 pathways — Iced Coffee) ─────────────────────────
  {
    title: 'Research & Bachelor Thesis in Germany', category: 'RESEARCH',
    summary: 'High-ranked GUC students may explore official routes for research exposure and bachelor-thesis work at Ulm University, University of Stuttgart, Fraunhofer HHI, TU Berlin, and GUC research labs.',
    competencyKeys: ['RESEARCH_EXPERIENCE', 'INTERNATIONAL_EXPOSURE', 'GERMAN_LANGUAGE', 'AI_DATA'],
    suggestedExperiences: ['Build a strong academic record.', 'Discuss thesis interests with GUC academic staff.', 'Apply for GUC Germany thesis placements or DAAD RISE.'],
    futureRoutes: ['Bachelor thesis at Ulm or Stuttgart', 'Fraunhofer HHI applied research', 'GUC AI & Robotics research labs'],
  },
  {
    title: 'Applied AI, Robotics & Systems Research', category: 'RESEARCH',
    summary: 'Join hands-on experimental research in machine learning, computer vision, robotics, embedded systems, or high-performance computing.',
    competencyKeys: ['RESEARCH_EXPERIENCE', 'AI_DATA', 'SOFTWARE_ENGINEERING', 'CV_PORTFOLIO'],
    suggestedExperiences: ['Reproduce a research paper and share clean code.', 'Participate in IEEE RAS Robotics or AI research challenges.', 'Approach GUC faculty labs for undergraduate research assistantships.'],
    futureRoutes: ['Undergraduate Research Assistant', 'Fraunhofer / TU Berlin Research Intern', 'Applied Scientist / R&D Engineer'],
  },
  {
    title: 'Undergraduate Research & Academic Publishing', category: 'RESEARCH',
    summary: 'Develop literature-review, academic-writing, and experimental methodology skills to publish workshop papers and prepare strong graduate applications.',
    competencyKeys: ['RESEARCH_EXPERIENCE', 'POSTGRADUATE_PREPARATION', 'CAREER_READINESS'],
    suggestedExperiences: ['Turn a standout course or bachelor project into a technical paper.', 'Learn LaTeX, citation management, and experimental evaluation.', 'Seek mentorship from GUC teaching assistants and professors.'],
    futureRoutes: ['Bachelor Thesis Distinction Track', 'Student Conference / Workshop Publication', 'GUC Research & Teaching Assistantship'],
  },
  {
    title: 'Fraunhofer & Industrial R&D Track', category: 'RESEARCH',
    summary: 'Bridge academic rigor and real-world engineering through applied research theses at Fraunhofer institutes and European corporate R&D labs.',
    competencyKeys: ['RESEARCH_EXPERIENCE', 'SOFTWARE_ENGINEERING', 'INDUSTRIAL_EXPERIENCE', 'INTERNATIONAL_EXPOSURE'],
    suggestedExperiences: ['Browse open Bachelor/Master thesis calls at Fraunhofer HHI and German R&D labs.', 'Build strong C++/Python experimental systems and benchmarking skills.', 'Coordinate a GUC co-supervisor before confirming an external thesis topic.'],
    futureRoutes: ['Fraunhofer HHI Applied Research Thesis', 'Industrial R&D Engineer (Siemens / Bosch / Vector)', 'Applied Research Internship in Germany'],
  },
  {
    title: 'DAAD RISE & International Summer Research', category: 'RESEARCH',
    summary: 'Target paid 10–12 week undergraduate summer research placements hosted by doctoral mentors at German and international universities.',
    competencyKeys: ['RESEARCH_EXPERIENCE', 'INTERNATIONAL_EXPOSURE', 'CV_PORTFOLIO', 'POSTGRADUATE_PREPARATION'],
    suggestedExperiences: ['Verify annual DAAD RISE and international summer research eligibility early.', 'Draft a concise research CV highlighting lab courses, code repos, and methods.', 'Request an academic reference letter from a GUC professor ahead of deadlines.'],
    futureRoutes: ['DAAD RISE Germany Summer Research', 'Visiting Undergraduate Lab Intern Abroad', 'Early PhD / MSc Supervisor Connections'],
  },
  {
    title: 'GUC Faculty Labs & Teaching Assistantship Prep', category: 'RESEARCH',
    summary: 'Build a strong on-campus academic track through GUC research groups (MRS Robotics, Neuro-Symbolic AI, Systems Labs) and junior TA mentoring.',
    competencyKeys: ['RESEARCH_EXPERIENCE', 'POSTGRADUATE_PREPARATION', 'NETWORKING', 'SOFTWARE_ENGINEERING'],
    suggestedExperiences: ['Attend MET/IET faculty research seminars and express interest in ongoing projects.', 'Volunteer as a peer tutor or lab mentor to strengthen technical communication.', 'Align your 7th–8th semester electives with your preferred GUC research lab.'],
    futureRoutes: ['GUC Undergraduate Research Assistant', 'GUC Junior Teaching Assistant (JTA)', 'Co-authored GUC–Germany Joint Thesis'],
  },

  // ── 5. POSTGRADUATE & SCHOLARSHIPS (6 pathways — Herbal Tea) ────────────────
  {
    title: 'Postgraduate Studies & Scholarships', category: 'POSTGRADUATE',
    summary: 'Explore concrete Master’s, PhD, DAAD, Erasmus Mundus, Baden-Württemberg-STIPENDIUM, and GUC MSc routes. Always confirm current entry requirements with the official provider.',
    competencyKeys: ['POSTGRADUATE_PREPARATION', 'RESEARCH_EXPERIENCE', 'CAREER_READINESS'],
    suggestedExperiences: ['Identify research and specialization interests.', 'Prepare statement of purpose and faculty references.', 'Track DAAD and Erasmus Mundus deadlines.'],
    futureRoutes: ['DAAD Study & PhD Scholarships', 'Erasmus Mundus Joint Masters', 'GUC MSc & German Public Universities'],
  },
  {
    title: 'DAAD & German Public MSc Track', category: 'POSTGRADUATE',
    summary: 'Navigate tuition-free English-taught German public Master’s degrees (TUM, RWTH Aachen, TU Berlin, Stuttgart, Ulm) and DAAD funding timelines.',
    competencyKeys: ['POSTGRADUATE_PREPARATION', 'GERMAN_LANGUAGE', 'RESEARCH_EXPERIENCE', 'INTERNATIONAL_EXPOSURE'],
    suggestedExperiences: ['Shortlist target MSc programmes on DAAD Finder.', 'Verify IELTS/TOEFL, credit-hour, and uni-assist deadlines early.', 'Request 2 academic recommendation letters before final year.'],
    futureRoutes: ['DAAD Study Scholarships (All Disciplines)', 'English-Taught Public MSc in Germany', 'Baden-Württemberg-STIPENDIUM'],
  },
  {
    title: 'Erasmus Mundus & PhD Fellowships', category: 'POSTGRADUATE',
    summary: 'Prepare competitive applications for fully funded European Joint Masters (EMJM), GERLS PhD fellowships, and international doctoral tracks.',
    competencyKeys: ['POSTGRADUATE_PREPARATION', 'RESEARCH_EXPERIENCE', 'INTERNATIONAL_EXPOSURE', 'CV_PORTFOLIO'],
    suggestedExperiences: ['Draft a tailored research proposal and motivation letter.', 'Build documented thesis or publication evidence.', 'Compare funding coverage on the Postgraduate Comparison page.'],
    futureRoutes: ['Erasmus Mundus Joint Masters (Full EU)', 'DAAD Doctoral & GERLS PhD Track', 'International Doctoral Fellowships'],
  },
  {
    title: 'GUC MSc & Graduate Assistantship Track', category: 'POSTGRADUATE',
    summary: 'Continue your research-oriented Master of Science right at GUC with Teaching Assistantship tuition support and joint German thesis supervision.',
    competencyKeys: ['POSTGRADUATE_PREPARATION', 'RESEARCH_EXPERIENCE', 'CAREER_READINESS', 'NETWORKING'],
    suggestedExperiences: ['Review GUC faculty MSc admission criteria and TA opening timelines.', 'Discuss MSc thesis continuation ideas with your Bachelor thesis supervisor.', 'Balance TA duties with research milestones and conference submissions.'],
    futureRoutes: ['GUC MSc with Teaching Assistantship', 'Binational GUC–German University Co-Supervision', 'Bridge to PhD Fellowships (GERLS / DAAD)'],
  },
  {
    title: 'Baden-Württemberg & Regional EU Grants', category: 'POSTGRADUATE',
    summary: 'Target merit-based regional and national European scholarships including Baden-Württemberg-STIPENDIUM, Deutschlandstipendium, Eiffel, and Chevening.',
    competencyKeys: ['POSTGRADUATE_PREPARATION', 'INTERNATIONAL_EXPOSURE', 'CV_PORTFOLIO', 'GERMAN_LANGUAGE'],
    suggestedExperiences: ['Map scholarship deadlines 9–12 months before your target intake.', 'Highlight community leadership, cross-cultural work, and academic impact.', 'Use the GUC Futures Postgraduate Comparison tool to compare living stipends.'],
    futureRoutes: ['Baden-Württemberg-STIPENDIUM', 'Deutschlandstipendium & State Grants', 'Chevening / France Excellence / Nordic Grants'],
  },
  {
    title: 'MBA, Tech Management & Dual-Degree Routes', category: 'POSTGRADUATE',
    summary: 'Combine engineering or informatics with management, innovation, and leadership through Master’s in Management & Technology or early-career MiM/MBA tracks.',
    competencyKeys: ['POSTGRADUATE_PREPARATION', 'CAREER_READINESS', 'NETWORKING', 'INDUSTRIAL_EXPERIENCE'],
    suggestedExperiences: ['Complete 1–2 internships spanning product, consulting, or operations.', 'Explore German Management & Technology MSc tracks (e.g., TUM-BWL, RWTH).', 'Prepare GMAT/GRE timelines if targeting top European business schools.'],
    futureRoutes: ['MSc in Management & Technology (Germany / EU)', 'Master in Management (MiM) / Engineering Management', 'Product & Strategy Leadership Track'],
  },
];

function daysFromNow(days) {
  return new Date(Date.now() + days * 86400000);
}

const SUMMER_BOOKLET = 'SCAD Summer Internship Booklet 2026';
const STARTUP_BOOKLET = 'SCAD Startup Career Fair E-Booklet 2026';
const GERMANY_WORKSHOP = 'GUC Germany Winter Workshops 2027';

// Legacy generic overview entries superseded by concrete individual opportunities below
const LEGACY_GENERIC_TITLES = [
  'GUC Exchange Programmes: Study, Internship & Language Routes',
  'GUC Berlin Semester Exchange',
  'Bachelor Thesis in Germany',
  'SCAD Postgraduate Announcements & Scholarship Guidance',
  'Ulm & Stuttgart Partner Summer School & Cultural Study Visit',
];

const opportunities = [
  // ═══════════════════════════════════════════════════════════════════════════
  // 1. SCAD INTERNSHIPS & PART-TIME JOBS
  // ═══════════════════════════════════════════════════════════════════════════
  {
    title: 'Aman Holding: Tech, Data & AI Summer Internship', type: 'INTERNSHIP', country: 'Egypt', city: 'Maadi, Cairo',
    workMode: 'HYBRID', stage: 'DURING_STUDY', fundingType: 'PAID', estimatedWeeklyHours: 32, durationWeeks: 4,
    industries: ['FinTech', 'Technology', 'Data & AI'],
    scadSource: SUMMER_BOOKLET,
    entryExpectations: 'Open to all GUC majors (2nd–5th year) interested in Tech, Data, AI, Product Management, or Finance.',
    applicationInstructions: 'Apply via the official Aman Holding portal or SCAD Career Portal.',
    summary: 'Paid, hybrid, 4-week SCAD summer internship across Tech, Data, AI, Product Management, Marketing, HR, and Finance. Open to all majors from 2nd to 5th year.',
    sourceUrl: 'https://aman.eg/en/home/', gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(75), expiresAt: daysFromNow(76),
    pathwayTitles: ['GUC Career Launch', 'AI & Data Career', 'FinTech, Growth & Tech Consulting'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 3, maximumSemester: 10, eligibleMajors: [], requiredCompetencyKeys: ['AI_DATA'] },
  },
  {
    title: 'Coligo Edu: QA & Product Testing Intern (Web & Mobile)', type: 'INTERNSHIP', country: 'Egypt', city: 'Maadi, Cairo',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'PAID', estimatedWeeklyHours: 40, durationWeeks: 8,
    industries: ['EdTech', 'Software'],
    scadSource: SUMMER_BOOKLET,
    entryExpectations: 'Strong attention to detail, logical thinking, and patience in testing web and mobile user flows.',
    applicationInstructions: 'Apply online via Coligo Edu SCAD Google Form (https://forms.gle/ajxjTo3id6VFFy3Z9).',
    summary: 'Paid 8–12 week full-time EdTech internship testing web and mobile applications, writing bug reports, and collaborating directly with product engineers.',
    sourceUrl: 'https://forms.gle/ajxjTo3id6VFFy3Z9', gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(65), expiresAt: daysFromNow(66),
    pathwayTitles: ['GUC Career Launch', 'Software Engineering & Backend Systems', 'Startup & Entrepreneurship Exploration', 'Social Impact & Sustainability Ventures'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 3, maximumSemester: 10, eligibleMajors: ['MET', 'IET'], requiredCompetencyKeys: ['SOFTWARE_ENGINEERING'] },
  },
  {
    title: 'Coligo Edu: UI/UX Design Intern', type: 'INTERNSHIP', country: 'Egypt', city: 'Maadi, Cairo',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'PAID', estimatedWeeklyHours: 40, durationWeeks: 8,
    industries: ['EdTech', 'Product Design'],
    scadSource: SUMMER_BOOKLET,
    entryExpectations: 'Strong visual taste, attention to detail, and wireframing/UI prototyping fundamentals.',
    applicationInstructions: 'Apply online via Coligo Edu SCAD Google Form (https://forms.gle/ajxjTo3id6VFFy3Z9).',
    summary: 'Paid 8–12 week UI/UX Design summer internship crafting student and educator experiences for Coligo Edu’s digital learning platform.',
    sourceUrl: 'https://forms.gle/ajxjTo3id6VFFy3Z9', gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(65), expiresAt: daysFromNow(66),
    pathwayTitles: ['UI/UX & Digital Product Design', 'Startup & Entrepreneurship Exploration', 'Product & Venture Building', 'Social Impact & Sustainability Ventures'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 3, maximumSemester: 10, eligibleMajors: ['MET', 'AA'], requiredCompetencyKeys: ['UI_UX_DESIGN'] },
  },
  {
    title: 'Coligo Edu: Product Operations Intern', type: 'INTERNSHIP', country: 'Egypt', city: 'Maadi, Cairo',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'PAID', estimatedWeeklyHours: 40, durationWeeks: 8,
    industries: ['EdTech', 'Product Operations'],
    scadSource: SUMMER_BOOKLET,
    entryExpectations: 'Strong analytical and research skills, bilingual Arabic/English communication, and spreadsheet fluency.',
    applicationInstructions: 'Apply online via Coligo Edu SCAD Google Form (https://forms.gle/ajxjTo3id6VFFy3Z9).',
    summary: 'Paid 8–12 week Product Operations internship supporting feature rollouts, analytics reporting, and cross-functional workflows for 3rd–5th year students.',
    sourceUrl: 'https://forms.gle/ajxjTo3id6VFFy3Z9', gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(68), expiresAt: daysFromNow(69),
    pathwayTitles: ['GUC Career Launch', 'Product & Venture Building', 'FinTech, Growth & Tech Consulting', 'MBA, Tech Management & Dual-Degree Routes'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 5, maximumSemester: 10, eligibleMajors: ['MET', 'IET', 'BI'] },
  },
  {
    title: 'Code Cult: Mobile Developer Intern (Flutter & React Native)', type: 'INTERNSHIP', country: 'Egypt', city: 'Maadi, Cairo',
    workMode: 'ON_SITE', stage: 'FINAL_YEAR', fundingType: 'PAID', estimatedWeeklyHours: 40, durationWeeks: 8,
    industries: ['Software Solutions', 'Mobile Development'],
    scadSource: SUMMER_BOOKLET,
    entryExpectations: '4th/5th year Computer Science or Software Engineering student with hands-on Flutter or React Native experience.',
    applicationInstructions: 'Email CV to Internship@codecult.dev — Subject: "GUC – Mobile Developer Intern".',
    summary: 'Paid 8-week full-time mobile engineering internship building production Flutter and React Native apps alongside senior engineers in Maadi.',
    sourceUrl: 'https://codecult.dev', gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(80), expiresAt: daysFromNow(81),
    pathwayTitles: ['GUC Career Launch', 'Software Engineering & Backend Systems', 'Startup & Entrepreneurship Exploration', 'Tech Freelancing & Indie Studio Building'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 7, maximumSemester: 10, eligibleMajors: ['MET', 'AA'], requiredCompetencyKeys: ['SOFTWARE_ENGINEERING'] },
  },
  {
    title: 'Code Cult: UI/UX Designer Intern', type: 'INTERNSHIP', country: 'Egypt', city: 'Maadi, Cairo',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'PAID', estimatedWeeklyHours: 40, durationWeeks: 8,
    industries: ['Software Solutions', 'Design'],
    scadSource: SUMMER_BOOKLET,
    entryExpectations: 'Proficiency in Figma and working knowledge of Adobe Photoshop and Illustrator.',
    applicationInstructions: 'Email portfolio & CV to Internship@codecult.dev — Subject: "GUC – UI/UX Designer".',
    summary: 'Paid 8-week UI/UX internship for 3rd–5th year MET and Applied Arts students designing modern web and mobile interfaces in Figma.',
    sourceUrl: 'https://codecult.dev', gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(80), expiresAt: daysFromNow(81),
    pathwayTitles: ['UI/UX & Digital Product Design', 'Startup & Entrepreneurship Exploration', 'Tech Freelancing & Indie Studio Building'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 5, maximumSemester: 10, eligibleMajors: ['MET', 'AA'], requiredCompetencyKeys: ['UI_UX_DESIGN'] },
  },
  {
    title: 'Cloudastick Systems: Salesforce Associate Intern', type: 'INTERNSHIP', country: 'Egypt', city: 'Cairo',
    workMode: 'HYBRID', stage: 'FINAL_YEAR', fundingType: 'PAID', estimatedWeeklyHours: 40, durationWeeks: 6,
    industries: ['Software', 'Cloud Consulting'],
    scadSource: SUMMER_BOOKLET,
    entryExpectations: '4th/5th year MET or BI student with strong problem-solving, analytical skills, and interest in enterprise cloud consulting.',
    applicationInstructions: 'Apply directly via Cloudastick Academy Associate portal.',
    summary: 'Paid 6–8 week internship with a Salesforce Gold Partner introducing senior MET and Business Informatics students to enterprise CRM engineering and consulting.',
    sourceUrl: 'https://www.cloudastick.com/CareerDetails/cloudastick_academy_associate', gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(85), expiresAt: daysFromNow(86),
    pathwayTitles: ['GUC Career Launch', 'Software Engineering & Backend Systems', 'FinTech, Growth & Tech Consulting', 'MBA, Tech Management & Dual-Degree Routes'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 7, maximumSemester: 10, eligibleMajors: ['MET', 'BI'], requiredCompetencyKeys: ['SOFTWARE_ENGINEERING'] },
  },
  {
    title: 'Forvis Mazars in Egypt: Junior IT Auditor Intern', type: 'INTERNSHIP', country: 'Egypt', city: 'Downtown Cairo',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'PAID', estimatedWeeklyHours: 40, durationWeeks: 4,
    industries: ['Consulting', 'Cybersecurity', 'IT Audit'],
    scadSource: SUMMER_BOOKLET,
    entryExpectations: '3rd–5th year GUC student in Computer Science, Information Engineering, or Business Informatics interested in IT audit and cybersecurity.',
    applicationInstructions: 'Apply online via Forvis Mazars Egypt Careers page.',
    summary: 'Paid 4-week IT Audit & Risk Advisory internship evaluating IT controls, cybersecurity posture, and enterprise systems for major clients.',
    sourceUrl: 'https://www.forvismazars.com/eg/en/why-join-us/job-application', gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(70), expiresAt: daysFromNow(71),
    pathwayTitles: ['GUC Career Launch', 'Cybersecurity & Cloud Engineering', 'FinTech, Growth & Tech Consulting'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 5, maximumSemester: 10, eligibleMajors: ['MET', 'IET', 'BI'], requiredCompetencyKeys: ['CYBERSECURITY'] },
  },
  {
    title: 'EBank: Gen E Summer Internship (Cybersecurity & Tech)', type: 'INTERNSHIP', country: 'Egypt', city: '5th Settlement, Cairo',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'PAID', estimatedWeeklyHours: 40, durationWeeks: 2,
    industries: ['Banking', 'Cybersecurity'],
    scadSource: SUMMER_BOOKLET,
    entryExpectations: '3rd–4th year MET or IET student with strong analytical skills and cybersecurity fundamentals.',
    applicationInstructions: 'Email CV to HC.Training@Ebank.com.eg — Subject: "GUC – Gen E Summer Internship (IT/Cybersecurity)". Note: Ask EBank to confirm a 4-week extension if you want this to count toward MET/IET SCAD credit.',
    summary: 'Paid 2-to-4-week banking technology & cybersecurity internship in the 5th Settlement. Note: MET/IET students must ensure 4 consecutive weeks for SCAD credit.',
    sourceUrl: 'https://ebank.com.eg/', gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(60), expiresAt: daysFromNow(61),
    pathwayTitles: ['GUC Career Launch', 'Cybersecurity & Cloud Engineering'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 5, maximumSemester: 8, eligibleMajors: ['MET', 'IET'], requiredCompetencyKeys: ['CYBERSECURITY'] },
  },
  {
    title: 'Arab Bank: Technology & Banking Summer Internship', type: 'INTERNSHIP', country: 'Egypt', city: 'New Cairo',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'UNPAID', estimatedWeeklyHours: 40, durationWeeks: 4,
    industries: ['Banking', 'Technology'],
    scadSource: SUMMER_BOOKLET,
    entryExpectations: '3rd–4th year student in MET, IET, BI, or MGT with Very Good academic standing or above.',
    applicationInstructions: 'Email CV to abdallah.hamdy@arabbank.com.eg — Subject: "GUC – Summer Internship".',
    summary: 'Four-week summer internship in New Cairo giving 3rd and 4th year technology and business students hands-on exposure to banking operations and digital systems.',
    sourceUrl: 'https://www.arabbank.com.eg', gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(72), expiresAt: daysFromNow(73),
    pathwayTitles: ['GUC Career Launch', 'FinTech, Growth & Tech Consulting', 'MBA, Tech Management & Dual-Degree Routes'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 5, maximumSemester: 8, eligibleMajors: ['MET', 'IET', 'BI', 'MGT'] },
  },
  {
    title: 'Forsa Property: DevOps Engineer (Part-Time Student Track)', type: 'PART_TIME_JOB', country: 'Egypt', city: 'New Cairo',
    workMode: 'HYBRID', stage: 'DURING_STUDY', fundingType: 'PAID', estimatedWeeklyHours: 20, durationWeeks: 8,
    industries: ['PropTech', 'Cloud & DevOps'],
    scadSource: STARTUP_BOOKLET,
    entryExpectations: 'Open to Students and Graduates with exposure to Linux, Docker/Kubernetes, cloud platforms (AWS/Azure/GCP), and CI/CD.',
    applicationInstructions: 'Apply at https://forsaprop.com/en/careers/technology/ or email careers@forsaprop.com — Subject: "GUC – DevOps Engineer".',
    summary: 'Startup Career Fair student-friendly part-time role (4 hrs/day, 20 hrs/week — within SCAD’s term-time limit) managing cloud infrastructure and CI/CD pipelines.',
    sourceUrl: 'https://forsaprop.com/en/careers/technology/', gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(90), expiresAt: daysFromNow(91),
    pathwayTitles: ['Cybersecurity & Cloud Engineering', 'Startup & Entrepreneurship Exploration', 'Product & Venture Building', 'GUC Career Launch'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 5, maximumSemester: 10, eligibleMajors: ['MET', 'IET'], requiredCompetencyKeys: ['CLOUD_DEVOPS'] },
  },
  {
    title: '34 Media Labs: Software & Mobile Engineering Track', type: 'INTERNSHIP', country: 'Egypt', city: 'Heliopolis, Cairo',
    workMode: 'ON_SITE', stage: 'FINAL_YEAR', fundingType: 'PAID', estimatedWeeklyHours: 40, durationWeeks: 8,
    industries: ['Software Development', 'Mobile & Web'],
    scadSource: STARTUP_BOOKLET,
    entryExpectations: 'Senior CS/MET/IET students skilled in web or mobile engineering (iOS/Android/React/UI-UX) looking for startup engineering experience.',
    applicationInstructions: 'Apply at https://34ml.com/careers/ or email HR@34ml.com — Subject: "GUC – Software Engineering Track".',
    summary: 'Startup Career Fair engineering opportunity with 34 Media Labs building user-centric web and mobile apps in Heliopolis.',
    sourceUrl: 'https://34ml.com/careers/', gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(88), expiresAt: daysFromNow(89),
    pathwayTitles: ['Software Engineering & Backend Systems', 'Startup & Entrepreneurship Exploration', 'Product & Venture Building', 'Startup Funding, Pitching & Incubators'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 7, maximumSemester: 10, eligibleMajors: ['MET', 'IET'], requiredCompetencyKeys: ['SOFTWARE_ENGINEERING'] },
  },
  // Non-MET SCAD listings (filtered out by default for MET students)
  {
    title: 'AlKarma Developments: Architecture Summer Internship', type: 'INTERNSHIP', country: 'Egypt', city: 'Sheikh Zayed',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'PAID', estimatedWeeklyHours: 40, durationWeeks: 4,
    industries: ['Real Estate & Construction', 'Architecture'],
    scadSource: SUMMER_BOOKLET,
    entryExpectations: 'Starting 2nd–4th year EMS or Architecture students.',
    applicationInstructions: 'Apply via official AlKarma Developments SCAD link.',
    summary: 'Paid, 4-week, full-time Architecture internship in Sheikh Zayed for Engineering & Materials Sciences and Architecture students.',
    sourceUrl: 'https://alkarmadevelopments.com/', gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(70), expiresAt: daysFromNow(71),
    pathwayTitles: ['GUC Career Launch'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 3, maximumSemester: 8, eligibleMajors: ['EMS', 'ARCH'] },
  },
  {
    title: 'Clorox Egypt: Finance Summer Intern', type: 'INTERNSHIP', country: 'Egypt', city: 'Maadi, Cairo',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'PAID', estimatedWeeklyHours: 40, durationWeeks: 8,
    industries: ['FMCG', 'Finance'],
    scadSource: SUMMER_BOOKLET,
    entryExpectations: '3rd–4th year Management Technology student with strong analytical and teamwork skills.',
    applicationInstructions: 'Email CV to Seeds@hcpc-clx.com — Subject: "GUC – Finance Intern".',
    summary: 'Paid 8-week Finance internship at Clorox Egypt in Maadi for Management Technology students.',
    sourceUrl: 'https://www.thecloroxcompany.com/', gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(74), expiresAt: daysFromNow(75),
    pathwayTitles: ['GUC Career Launch'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 5, maximumSemester: 8, eligibleMajors: ['MGT'] },
  },
  {
    title: 'BirdNest: People & Culture Summer Internship', type: 'INTERNSHIP', country: 'Egypt', city: 'New Cairo',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'PAID', estimatedWeeklyHours: 30, durationWeeks: 4,
    industries: ['Hospitality', 'Human Resources'],
    scadSource: SUMMER_BOOKLET,
    entryExpectations: '2nd–4th year Management or Business Informatics student interested in HR and People Operations.',
    applicationInstructions: 'Email CV to People@birdnestlife.com — Subject: "GUC – People & Culture Intern".',
    summary: 'Paid 4-week People & Culture summer internship in New Cairo for Management and Business Informatics students.',
    sourceUrl: 'https://birdnestlife.com/', gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(76), expiresAt: daysFromNow(77),
    pathwayTitles: ['Startup & Entrepreneurship Exploration'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 3, maximumSemester: 8, eligibleMajors: ['MGT', 'BI'] },
  },
  {
    title: 'Aly Arafa: Product Design Internship', type: 'INTERNSHIP', country: 'Egypt', city: '3rd Settlement, Cairo',
    workMode: 'ON_SITE', stage: 'FINAL_YEAR', fundingType: 'PAID', estimatedWeeklyHours: 35, durationWeeks: 2,
    industries: ['Industrial Design', 'Product Design'],
    scadSource: SUMMER_BOOKLET,
    entryExpectations: '4th–5th year Applied Arts student proficient in design software.',
    applicationInstructions: 'Apply via official Aly Arafa SCAD listing.',
    summary: 'Paid 2-week full-time product design internship for Applied Arts students.',
    sourceUrl: 'https://alyarafa.com/', gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(62), expiresAt: daysFromNow(63),
    pathwayTitles: ['Startup & Entrepreneurship Exploration'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 7, maximumSemester: 10, eligibleMajors: ['AA'], requiredCompetencyKeys: ['UI_UX_DESIGN'] },
  },
  {
    title: 'Akhnaton Trading: Pharmaceutical Maintenance Engineer Intern', type: 'INTERNSHIP', country: 'Egypt', city: 'Downtown Cairo',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'UNPAID', estimatedWeeklyHours: 40, durationWeeks: 6,
    industries: ['Engineering', 'Pharmaceuticals'],
    scadSource: SUMMER_BOOKLET,
    entryExpectations: '3rd–5th year IET, EMS, or Pharmacy & Biotechnology student interested in pharmaceutical machinery maintenance.',
    applicationInstructions: 'Email CV to careers@akhnatontrade.com — Subject: "GUC – Maintenance Engineer Intern".',
    summary: 'Six-week industrial engineering internship supporting installation, preventive maintenance, and troubleshooting of pharmaceutical machinery.',
    sourceUrl: 'https://www.akhnatontrade.com/', gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(78), expiresAt: daysFromNow(79),
    pathwayTitles: ['GUC Career Launch'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 5, maximumSemester: 10, eligibleMajors: ['IET', 'EMS', 'PH & BIO'] },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. GERMANY WORKSHOPS (Real GUC Berlin & Ulm Winter 2027 Workshops)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    title: 'Agents Assemble: The Agentic AI Bootcamp (GUC Berlin)', type: 'WORKSHOP', country: 'Germany', city: 'Berlin',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'SELF_FUNDED', durationWeeks: 1,
    industries: ['Agentic AI', 'LLMs', 'Digital Finance'],
    scadSource: GERMANY_WORKSHOP,
    entryExpectations: '5th, 7th, or 9th semester IET & MET students; minimum GPA 3.0; basic Python programming. Price: €870 (workshop, B&B accommodation, airport-hotel bus; excludes flights/visa).',
    applicationInstructions: 'Register via GUC Student Portal → Reservation → Trip Reservation. Pay at Student Financial Affairs / CIB upon confirmation, then submit visa documents to Travel Office (N Building, 1st floor — Mrs. Mariam Ahmed). Note: Workshops do NOT count as a valid SCAD internship.',
    summary: 'Hands-on 1-week Berlin Campus workshop (Jan 16–23, 2027) led by Dr. Nourhan Ehab & Assoc. Prof. Mervat Abuelkheir: build LLM tool-calling agents & multi-agent systems, attend Prof. Martin Walther’s Digital Finance talk, visit Futurium Berlin, and compete in a 1-day Agentic AI Hackathon.',
    sourceUrl: sources.berlinExchange, gucRelationship: 'GUC_OWNED',
    applicationDeadline: daysFromNow(45), expiresAt: daysFromNow(46),
    pathwayTitles: ['Germany Exchange & International Exposure', 'GUC Berlin & Ulm Winter Workshops', 'AI & Data Career', 'Startup & Entrepreneurship Exploration'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 5, maximumSemester: 9, eligibleMajors: ['MET', 'IET'], requiredCompetencyKeys: ['AI_DATA'] },
  },
  {
    title: 'From Gaming Graphics to Engineering Digital Twins (GUC Berlin)', type: 'WORKSHOP', country: 'Germany', city: 'Berlin',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'SELF_FUNDED', durationWeeks: 1,
    industries: ['3D Graphics', 'Digital Twins', 'Wireless Systems'],
    scadSource: GERMANY_WORKSHOP,
    entryExpectations: '3rd–9th semester Engineering & BI students; any GPA, no prerequisites. Price: €770 (workshop, B&B accommodation, program; excludes flights/visa).',
    applicationInstructions: 'Register via GUC Student Portal → Reservation → Trip Reservation, then complete payment at Student Financial Affairs / CIB and submit visa documents to Travel Office (N Building, 1st floor). Note: Does NOT count as a SCAD internship.',
    summary: '1-week Berlin workshop (Jan 16–22, 2027) by Prof. Ahmed El-Mahdy (Faculty of IET): Unreal Engine ray tracing, simulating a Wi-Fi Digital Twin of the Berlin campus, a hands-on mini-project, and an official research visit to Fraunhofer HHI.',
    sourceUrl: sources.berlinExchange, gucRelationship: 'GUC_OWNED',
    applicationDeadline: daysFromNow(45), expiresAt: daysFromNow(46),
    pathwayTitles: ['Germany Exchange & International Exposure', 'GUC Berlin & Ulm Winter Workshops', 'Fraunhofer & Industrial R&D Track'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 3, maximumSemester: 9, eligibleMajors: ['MET', 'IET', 'EMS', 'ARCH', 'CIVIL', 'BI'] },
  },
  {
    title: 'MAGIC: Multi-Agent Intelligence & Autonomous Vehicles (Ulm)', type: 'WORKSHOP', country: 'Germany', city: 'Ulm & Munich',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'SELF_FUNDED', durationWeeks: 2,
    industries: ['Autonomous Vehicles', 'Robotics', 'Multi-Agent AI'],
    scadSource: GERMANY_WORKSHOP,
    entryExpectations: '3rd semester onwards from EMS, MET, IET & related engineering/informatics majors; no minimum GPA or prerequisites. Price: €1,780 (workshop & B&B; excludes flights/visa).',
    applicationInstructions: 'Register via GUC Student Portal → Reservation → Trip Reservation, pay at Student Financial Affairs / CIB, and submit German visa documents to Travel Office (N Building, 1st floor). Note: Does NOT count as a SCAD internship.',
    summary: 'Winter workshop at German Universities Ulm Campus (Jan 13–22, 2027) led by Assoc. Prof. Omar M. Shehata: hands-on Connected & Autonomous Vehicles on VECTOR platforms plus lab visits to CPM Lab Munich, TU Munich (RoboRacer), and University of Stuttgart / Vector Informatik.',
    sourceUrl: sources.exchange, gucRelationship: 'GUC_OWNED',
    applicationDeadline: daysFromNow(45), expiresAt: daysFromNow(46),
    pathwayTitles: ['Germany Exchange & International Exposure', 'GUC Berlin & Ulm Winter Workshops', 'Embedded Systems, Robotics & IoT Career', 'Research & Bachelor Thesis in Germany', 'Applied AI, Robotics & Systems Research'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 3, maximumSemester: 10, eligibleMajors: ['MET', 'IET', 'EMS', 'ARCH', 'CIVIL'] },
  },
  {
    title: 'Smart Mega Warehouse Automation & Process Optimization (Berlin)', type: 'WORKSHOP', country: 'Germany', city: 'Berlin',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'SELF_FUNDED', durationWeeks: 2,
    industries: ['Supply Chain Automation', 'IoT & Simulation', 'Data Analytics'],
    scadSource: GERMANY_WORKSHOP,
    entryExpectations: 'Engineering & Business Informatics/CS undergraduates; minimum GPA 3.0; max 30 students. Price: €1,470 (workshop, B&B, airport-hotel bus; excludes flights/visa).',
    applicationInstructions: 'Register via GUC Student Portal → Reservation → Trip Reservation, complete payment at Student Financial Affairs / CIB, and submit visa papers to Travel Office (N Building, 1st floor). Note: Does NOT count as a SCAD internship.',
    summary: '2-week Berlin winter workshop (Jan 16–30, 2027) led by Dr.-Ing. Mona Ali & Prof. Dr. Lamia Shihata: AnyLogic/FlexSim simulation, AWS IoT/MQTT, Python & Power BI analytics, industrial visits to Amazon/Zalando Fulfillment Center & All About Automation 2027, plus a capstone showcase.',
    sourceUrl: sources.berlinExchange, gucRelationship: 'GUC_OWNED',
    applicationDeadline: daysFromNow(45), expiresAt: daysFromNow(46),
    pathwayTitles: ['Germany Exchange & International Exposure', 'GUC Berlin & Ulm Winter Workshops', 'Embedded Systems, Robotics & IoT Career', 'European Mobility & German Career Prep'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 3, maximumSemester: 10, eligibleMajors: ['MET', 'IET', 'EMS', 'ARCH', 'CIVIL', 'BI'] },
  },
  {
    title: 'Digital Construction: BIM, IoT & Digital Twins (GUC Berlin)', type: 'WORKSHOP', country: 'Germany', city: 'Berlin',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'SELF_FUNDED', durationWeeks: 2,
    industries: ['Digital Construction', 'BIM', 'Project Management'],
    scadSource: GERMANY_WORKSHOP,
    entryExpectations: 'EMS, Civil, Architecture, and Materials Engineering students; no minimum GPA or prerequisites. Price: €1,510 (workshop, B&B, airport-hotel bus; excludes flights/visa).',
    applicationInstructions: 'Register via GUC Student Portal → Reservation → Trip Reservation, pay at Student Financial Affairs / CIB, and hand in visa papers at Travel Office (N Building, 1st floor). Note: Does NOT count as a SCAD internship.',
    summary: '2-week Berlin winter workshop (Jan 13–28, 2027) by Assoc. Prof. Ayman Nassar exploring BIM (LOD 100–500), drones/IoT site monitoring, AI digital twins, cloud platforms (Procore/Autodesk), and a guest lecture by Dr.-Ing. Manuel H.',
    sourceUrl: sources.berlinExchange, gucRelationship: 'GUC_OWNED',
    applicationDeadline: daysFromNow(45), expiresAt: daysFromNow(46),
    pathwayTitles: ['Germany Exchange & International Exposure', 'GUC Berlin & Ulm Winter Workshops'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 3, maximumSemester: 10, eligibleMajors: ['EMS', 'CIVIL', 'ARCH'] },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. SEMESTER EXCHANGE & STUDY ABROAD (Genuine Exchange Programmes Only)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    title: 'GUC Berlin Semester Abroad (Full ECTS Exchange Semester)', type: 'EXCHANGE', country: 'Germany', city: 'Berlin',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'SELF_FUNDED', durationWeeks: 16,
    industries: ['Semester Exchange', 'ECTS Credits'],
    scadSource: 'GUC Berlin Campus',
    entryExpectations: 'Active GUC registration, good academic standing, and compliance with travel, visa, and semester tuition/payment conditions.',
    applicationInstructions: 'Apply through the GUC Student Portal → Berlin Semester Abroad window and confirm course equivalency with your faculty.',
    summary: 'Spend a full credit-bearing academic semester at the GUC Berlin campus taking ECTS-accredited engineering, computer science, BI, or management courses taught by German and international faculty.',
    sourceUrl: sources.berlinExchange, gucRelationship: 'GUC_OWNED',
    applicationDeadline: daysFromNow(95), expiresAt: daysFromNow(96),
    pathwayTitles: ['Germany Exchange & International Exposure', 'GUC Berlin Full Semester Abroad', 'European Mobility & German Career Prep'],
    eligibilityRules: { studentTypes: ['NORMAL'], minimumSemester: 5, maximumSemester: 8, eligibleMajors: [] },
  },
  {
    title: 'Ulm University Semester Exchange (GUC Patron University)', type: 'EXCHANGE', country: 'Germany', city: 'Ulm',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'PARTIAL_SCHOLARSHIP', durationWeeks: 16,
    industries: ['Semester Exchange', 'Computer Science & Engineering'],
    scadSource: 'GUC German Office (Ulm)',
    entryExpectations: 'Good academic standing and faculty nomination for a credit-transferable exchange semester at GUC’s founding patron Ulm University.',
    applicationInstructions: 'Submit exchange application via the GUC International Office and coordinate learning agreement with your faculty advisor.',
    summary: 'Study for an exchange semester at Ulm University in Baden-Württemberg — GUC’s founding patron university — with course credits aligned to GUC MET, IET, EMS, and Pharmacy curricula.',
    sourceUrl: sources.partners, gucRelationship: 'GUC_PARTNER',
    applicationDeadline: daysFromNow(105), expiresAt: daysFromNow(106),
    pathwayTitles: ['Germany Exchange & International Exposure', 'Patron University Exchange (Ulm & Stuttgart)', 'European Mobility & German Career Prep'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 5, maximumSemester: 8, eligibleMajors: ['MET', 'IET', 'EMS', 'PH & BIO'] },
  },
  {
    title: 'University of Stuttgart Semester Exchange (GUC Patron University)', type: 'EXCHANGE', country: 'Germany', city: 'Stuttgart',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'PARTIAL_SCHOLARSHIP', durationWeeks: 16,
    industries: ['Semester Exchange', 'Engineering & Architecture'],
    scadSource: 'GUC Patron University Network',
    entryExpectations: 'Strong academic standing and approved learning agreement for 1 semester at University of Stuttgart (Engineering, CS, or Architecture).',
    applicationInstructions: 'Apply through GUC International Office bilateral exchange calls and verify English/German course availability.',
    summary: 'Complete a credit-bearing exchange semester at GUC’s founding patron University of Stuttgart — renowned across Germany for Computer Science, Software Engineering, Automotive, and Architecture.',
    sourceUrl: sources.uniStuttgart, gucRelationship: 'GUC_PARTNER',
    applicationDeadline: daysFromNow(110), expiresAt: daysFromNow(111),
    pathwayTitles: ['Germany Exchange & International Exposure', 'Patron University Exchange (Ulm & Stuttgart)', 'European Mobility & German Career Prep'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 5, maximumSemester: 8, eligibleMajors: ['MET', 'IET', 'EMS', 'ARCH', 'CIVIL'] },
  },
  {
    title: 'Erasmus+ & German Partner University Mobility (TU Berlin / Mannheim / Tübingen)', type: 'EXCHANGE', country: 'Germany', city: 'Berlin, Mannheim & Tübingen',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'PARTIAL_SCHOLARSHIP', durationWeeks: 16,
    industries: ['Erasmus+ Mobility', 'Study Abroad'],
    scadSource: 'GUC International Office',
    entryExpectations: 'Competitive academic standing and meeting annual Erasmus+ / DAAD partner-university selection & language criteria.',
    applicationInstructions: 'Follow GUC International Office announcements and apply via Student Portal → Reservation → Erasmus School / Exchange.',
    summary: 'Apply for a funded Erasmus+ or bilateral study-abroad semester at GUC’s German partner universities including TU Berlin, University of Mannheim, and University of Tübingen.',
    sourceUrl: sources.exchange, gucRelationship: 'GUC_PARTNER',
    applicationDeadline: daysFromNow(115), expiresAt: daysFromNow(116),
    pathwayTitles: ['Germany Exchange & International Exposure', 'Erasmus+ & European Summer Schools', 'European Mobility & German Career Prep'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 4, maximumSemester: 8, eligibleMajors: [] },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. RESEARCH & BACHELOR THESIS
  // ═══════════════════════════════════════════════════════════════════════════
  {
    title: 'Ulm University: Bachelor Thesis in AI, Embedded & Media Systems', type: 'RESEARCH', country: 'Germany', city: 'Ulm',
    workMode: 'ON_SITE', stage: 'FINAL_YEAR', fundingType: 'STIPEND', estimatedWeeklyHours: 30, durationWeeks: 24,
    industries: ['Computer Science Research', 'AI & Media Informatics'],
    scadSource: 'GUC German Office (Ulm)',
    entryExpectations: 'High-ranked final-year MET/IET student with approved GUC + Ulm University co-supervisors.',
    applicationInstructions: 'Apply during the GUC Bachelor Thesis Abroad call via the Student Portal → Thesis section and GUC German Office in Ulm.',
    summary: 'Complete a 6-month on-site Bachelor thesis at GUC’s founding patron Ulm University across Media Informatics, Machine Learning, Distributed Systems, or Embedded Architecture, with placement coordination via the GUC German Office.',
    sourceUrl: sources.partners, gucRelationship: 'GUC_PARTNER',
    applicationDeadline: daysFromNow(100), expiresAt: daysFromNow(101),
    pathwayTitles: ['Research & Bachelor Thesis in Germany', 'Applied AI, Robotics & Systems Research', 'Patron University Exchange (Ulm & Stuttgart)'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 7, maximumSemester: 10, eligibleMajors: ['MET', 'IET'], requiredCompetencyKeys: ['SOFTWARE_ENGINEERING'] },
  },
  {
    title: 'University of Stuttgart: Software, Simulation & Systems Thesis', type: 'RESEARCH', country: 'Germany', city: 'Stuttgart',
    workMode: 'ON_SITE', stage: 'FINAL_YEAR', fundingType: 'STIPEND', estimatedWeeklyHours: 30, durationWeeks: 24,
    industries: ['Software Engineering Research', 'Simulation & Robotics'],
    scadSource: 'GUC Patron University Network',
    entryExpectations: 'Top-ranked final-year MET, IET, or EMS student with strong academic record and faculty nomination.',
    applicationInstructions: 'Check open institute topics on University of Stuttgart faculty pages and submit nomination through the GUC International Office.',
    summary: '6-month Bachelor thesis placement at GUC patron University of Stuttgart in Computer Science, Software Engineering, Visualization, or Automation & Control institutes.',
    sourceUrl: sources.uniStuttgart, gucRelationship: 'GUC_PARTNER',
    applicationDeadline: daysFromNow(105), expiresAt: daysFromNow(106),
    pathwayTitles: ['Research & Bachelor Thesis in Germany', 'Applied AI, Robotics & Systems Research', 'Fraunhofer & Industrial R&D Track'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 7, maximumSemester: 10, eligibleMajors: ['MET', 'IET', 'EMS'], requiredCompetencyKeys: ['SOFTWARE_ENGINEERING'] },
  },
  {
    title: 'Fraunhofer HHI (Berlin): AI, Computer Vision & Wireless Thesis', type: 'RESEARCH', country: 'Germany', city: 'Berlin',
    workMode: 'ON_SITE', stage: 'FINAL_YEAR', fundingType: 'STIPEND', estimatedWeeklyHours: 30, durationWeeks: 24,
    industries: ['Applied Research', 'Computer Vision & 6G'],
    scadSource: 'GUC–Fraunhofer Collaboration',
    entryExpectations: 'Final-year MET/IET student with strong Python/C++, signal processing, computer vision, or ML foundations.',
    applicationInstructions: 'Browse open thesis topics at Fraunhofer HHI careers/theses portal and coordinate GUC faculty co-supervision.',
    summary: 'Conduct applied Bachelor thesis research in Berlin with Fraunhofer Heinrich Hertz Institute (HHI) in Explainable AI, 3D video/graphics, photonic networks, or next-generation wireless communications.',
    sourceUrl: sources.fraunhoferHhi, gucRelationship: 'GUC_PARTNER',
    applicationDeadline: daysFromNow(95), expiresAt: daysFromNow(96),
    pathwayTitles: ['Research & Bachelor Thesis in Germany', 'Fraunhofer & Industrial R&D Track', 'Applied AI, Robotics & Systems Research'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 7, maximumSemester: 10, eligibleMajors: ['MET', 'IET'], requiredCompetencyKeys: ['AI_DATA'] },
  },
  {
    title: 'GUC Multi-Robot Systems (MRS) & Autonomous Vehicles Lab', type: 'RESEARCH', country: 'Egypt', city: 'New Cairo (GUC)',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'UNPAID', estimatedWeeklyHours: 10, durationWeeks: 12,
    industries: ['Robotics Research', 'Autonomous Vehicles'],
    scadSource: 'GUC Faculty Research Group',
    entryExpectations: 'Undergraduate MET, IET, or EMS students interested in multi-agent robotics, computer vision, ROS, or connected vehicles.',
    applicationInstructions: 'Reach out to the GUC Multi-Robot Systems (MRS) Research Group / DRIVe-IT Hub with your transcript and project links.',
    summary: 'Join GUC’s on-campus Multi-Robot Systems Research Group (linked to the MAGIC Ulm lab network) for undergraduate research assistance, IEEE publications, or Bachelor thesis topics in autonomous mobility.',
    sourceUrl: sources.gucHome, gucRelationship: 'FACULTY_SPONSORED',
    applicationDeadline: daysFromNow(85), expiresAt: daysFromNow(86),
    pathwayTitles: ['Research & Bachelor Thesis in Germany', 'Applied AI, Robotics & Systems Research', 'GUC Faculty Labs & Teaching Assistantship Prep', 'Embedded Systems, Robotics & IoT Career'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 5, maximumSemester: 10, eligibleMajors: ['MET', 'IET', 'EMS'] },
  },
  {
    title: 'GUC Neuro-Symbolic & Trustworthy AI Research & Thesis Track', type: 'RESEARCH', country: 'Egypt', city: 'New Cairo (GUC)',
    workMode: 'HYBRID', stage: 'DURING_STUDY', fundingType: 'UNPAID', estimatedWeeklyHours: 10, durationWeeks: 12,
    industries: ['Artificial Intelligence', 'NLP & Reasoning'],
    scadSource: 'GUC MET CSE Department',
    entryExpectations: 'MET/IET undergraduates (Sem 5+) with Python & Algorithms foundations interested in explainable AI, NLP, and multi-agent reasoning.',
    applicationInstructions: 'Contact MET CSE faculty supervisors during Bachelor Project topic selection or undergraduate research open calls.',
    summary: 'Undergraduate research and Bachelor thesis track in the GUC Computer Science & Engineering department focusing on Neuro-Symbolic AI, Knowledge Representation, Explainable AI, and trustworthy LLM agents.',
    sourceUrl: sources.gucHome, gucRelationship: 'FACULTY_SPONSORED',
    applicationDeadline: daysFromNow(90), expiresAt: daysFromNow(91),
    pathwayTitles: ['Research & Bachelor Thesis in Germany', 'Undergraduate Research & Academic Publishing', 'GUC Faculty Labs & Teaching Assistantship Prep', 'Postgraduate Studies & Scholarships'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 5, maximumSemester: 10, eligibleMajors: ['MET', 'IET'], requiredCompetencyKeys: ['AI_DATA'] },
  },
  {
    title: 'DAAD RISE Germany: Summer Research Internships in Science & Eng', type: 'RESEARCH', country: 'Germany', city: 'Nationwide',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'STIPEND', estimatedWeeklyHours: 35, durationWeeks: 10,
    industries: ['University Research', 'Science & Engineering'],
    scadSource: 'DAAD Official Programme',
    entryExpectations: 'Undergraduate STEM students matching current DAAD RISE institutional eligibility criteria; confirm home-university eligibility on DAAD portal.',
    applicationInstructions: 'Review current RISE Germany eligibility and open PhD lab placements on the official DAAD RISE portal.',
    summary: 'Paid 10–12 week summer research placements matching undergraduates with doctoral researchers at leading German universities and research institutes across CS, engineering, and life sciences.',
    sourceUrl: sources.daadRise, gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(120), expiresAt: daysFromNow(121),
    pathwayTitles: ['Research & Bachelor Thesis in Germany', 'DAAD RISE & International Summer Research', 'Germany Exchange & International Exposure'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 3, maximumSemester: 8, eligibleMajors: ['MET', 'IET', 'EMS', 'PH & BIO'] },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. POSTGRADUATE STUDIES & SCHOLARSHIPS
  // ═══════════════════════════════════════════════════════════════════════════
  {
    title: 'DAAD Study Scholarships: Master’s in Germany (All Disciplines)', type: 'SCHOLARSHIP', country: 'Germany', city: 'Nationwide',
    workMode: 'ON_SITE', stage: 'AFTER_GRADUATION', fundingType: 'FULL_SCHOLARSHIP',
    industries: ['Postgraduate Scholarships', 'Study in Germany'],
    scadSource: 'DAAD Regional Office Cairo',
    entryExpectations: 'Graduating seniors or bachelor’s graduates from Egypt with strong academic standing, motivation letter, and German/English proficiency per target university.',
    applicationInstructions: 'Review annual Egypt call dates and submit online via the DAAD Portal (DAAD Regional Office Cairo hosts regular info sessions for GUC students).',
    summary: 'Flagship DAAD full scholarship for Egyptian graduates pursuing a 1–2 year Master’s degree at a state-recognized German university, covering monthly stipend (€992+), health insurance, and travel allowance.',
    sourceUrl: sources.daadEgypt, gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(140), expiresAt: daysFromNow(141),
    pathwayTitles: ['Postgraduate Studies & Scholarships', 'DAAD & German Public MSc Track'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], eligibleMajors: [] },
  },
  {
    title: 'Erasmus Mundus Joint Masters (EMJM) Full EU Scholarships', type: 'SCHOLARSHIP', country: 'European Union', city: 'Multi-country Europe',
    workMode: 'ON_SITE', stage: 'AFTER_GRADUATION', fundingType: 'FULL_SCHOLARSHIP',
    industries: ['AI & Data Science', 'Cybersecurity', 'European Masters'],
    scadSource: 'European Commission EACEA',
    entryExpectations: 'Bachelor’s degree (or final-year expected graduation letter), competitive academic record, CV, references, and English proficiency (IELTS/TOEFL).',
    applicationInstructions: 'Search the official Erasmus Mundus Catalogue by discipline (e.g., AI, Cybersecurity, Robotics, Big Data) and apply directly to up to 3 joint programmes.',
    summary: 'Highly competitive European Union full scholarships covering full tuition waivers, visa/travel costs, and ~€1,400/month living allowance while studying across 2–3 European partner universities.',
    sourceUrl: sources.erasmusMundus, gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(130), expiresAt: daysFromNow(131),
    pathwayTitles: ['Postgraduate Studies & Scholarships', 'Erasmus Mundus & PhD Fellowships'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], eligibleMajors: [] },
  },
  {
    title: 'Baden-Württemberg-STIPENDIUM (Ulm / Stuttgart / Tübingen)', type: 'SCHOLARSHIP', country: 'Germany', city: 'Baden-Württemberg',
    workMode: 'ON_SITE', stage: 'FINAL_YEAR', fundingType: 'PARTIAL_SCHOLARSHIP',
    industries: ['Baden-Württemberg Exchange', 'Postgraduate Mobility'],
    scadSource: 'Baden-Württemberg Stiftung',
    entryExpectations: 'Strong academic merit for exchange semesters, thesis stays, or postgraduate study at Baden-Württemberg partner universities (including Ulm & Stuttgart).',
    applicationInstructions: 'Confirm current institutional nomination cycles with the GUC International Office and the host university in Baden-Württemberg.',
    summary: 'Merit-based scholarship program from the Baden-Württemberg Foundation supporting international study and research stays at partner universities in GUC’s patron state.',
    sourceUrl: sources.bwStipendium, gucRelationship: 'GUC_PARTNER',
    applicationDeadline: daysFromNow(115), expiresAt: daysFromNow(116),
    pathwayTitles: ['Postgraduate Studies & Scholarships', 'Baden-Württemberg & Regional EU Grants', 'Germany Exchange & International Exposure', 'Patron University Exchange (Ulm & Stuttgart)'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], eligibleMajors: [] },
  },
  {
    title: 'GUC Master of Science (MSc) & Teaching Assistantship Track', type: 'MASTERS', country: 'Egypt', city: 'New Cairo (GUC)',
    workMode: 'ON_SITE', stage: 'AFTER_GRADUATION', fundingType: 'PARTIAL_SCHOLARSHIP',
    industries: ['Graduate Studies', 'Academia & Research'],
    scadSource: 'GUC Graduate Studies',
    entryExpectations: 'Completed GUC or equivalent Bachelor’s degree meeting faculty MSc admission criteria; TA tuition support available for top-ranked graduates.',
    applicationInstructions: 'Check faculty-specific MSc admission calendars and TA openings via the GUC Postgraduate Studies portal.',
    summary: 'Research-oriented MSc degrees across MET (Computer Science & Media Engineering), IET, EMS, BI, Management, and Pharmacy — with Teaching Assistantship routes and joint German thesis supervision.',
    sourceUrl: sources.gucPostgrad, gucRelationship: 'GUC_OWNED',
    applicationDeadline: daysFromNow(150), expiresAt: daysFromNow(151),
    pathwayTitles: ['Postgraduate Studies & Scholarships', 'GUC MSc & Graduate Assistantship Track', 'GUC Faculty Labs & Teaching Assistantship Prep'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], eligibleMajors: [] },
  },
  {
    title: 'DAAD Doctoral Programmes & GERLS PhD Scholarships (Germany)', type: 'PHD', country: 'Germany', city: 'Nationwide',
    workMode: 'ON_SITE', stage: 'AFTER_GRADUATION', fundingType: 'FULL_SCHOLARSHIP',
    industries: ['Doctoral Research', 'PhD Funding'],
    scadSource: 'DAAD Official Programme',
    entryExpectations: 'Completed Master’s degree (or exceptional research proposal), German university supervisor invitation, and academic references.',
    applicationInstructions: 'Explore DAAD Research Grants for Doctoral Programmes and the German-Egyptian Research Long-Term Scholarship (GERLS) on DAAD’s official database.',
    summary: 'Fully funded doctoral research scholarships supporting full PhDs or binational sandwich PhDs at German universities and research institutes (monthly grant, research allowance, travel & insurance).',
    sourceUrl: sources.daadScholarships, gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(160), expiresAt: daysFromNow(161),
    pathwayTitles: ['Postgraduate Studies & Scholarships', 'Erasmus Mundus & PhD Fellowships', 'Research & Bachelor Thesis in Germany', 'Undergraduate Research & Academic Publishing'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], eligibleMajors: [] },
  },
  {
    title: 'English-Taught Public MSc Programmes in Germany (DAAD Finder)', type: 'MASTERS', country: 'Germany', city: 'Munich, Aachen, Berlin & more',
    workMode: 'ON_SITE', stage: 'AFTER_GRADUATION', fundingType: 'SELF_FUNDED',
    industries: ['Computer Science MSc', 'AI & Robotics MSc'],
    scadSource: 'DAAD Programme Database',
    entryExpectations: 'Recognized Bachelor’s degree (GUC degrees are German-accredited), subject credit matching, and IELTS/TOEFL; confirm state tuition rules (most German states charge only semester contribution).',
    applicationInstructions: 'Filter English-taught MSc degrees in CS, AI, Data Science, or Management on the official DAAD International Programmes finder.',
    summary: 'Direct gateway to over 1,500 English-taught Master’s degrees at German public universities including TU Berlin, RWTH Aachen, TU Munich, Ulm University, and University of Stuttgart.',
    sourceUrl: sources.daadPrograms, gucRelationship: 'OFFICIALLY_VERIFIED',
    applicationDeadline: daysFromNow(155), expiresAt: daysFromNow(156),
    pathwayTitles: ['Postgraduate Studies & Scholarships', 'DAAD & German Public MSc Track', 'MBA, Tech Management & Dual-Degree Routes'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], eligibleMajors: [] },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. OFFICIAL PORTALS & COMPETITIONS
  // ═══════════════════════════════════════════════════════════════════════════
  {
    title: 'SCAD Career Portal: Ongoing Jobs & Internships', type: 'INTERNSHIP', country: 'Egypt', city: 'Cairo',
    workMode: 'HYBRID', stage: 'DURING_STUDY', fundingType: 'PAID', estimatedWeeklyHours: 16,
    industries: ['Technology', 'Engineering', 'Business'],
    scadSource: 'GUC SCAD Career Portal',
    applicationInstructions: 'Sign in with your active GUC student email at jobfair.guc.edu.eg to browse live employer postings and register for SCAD fairs.',
    summary: 'GUC SCAD’s official portal for ongoing jobs, internships, career coaching, CV clinics, and employer events throughout the academic year.',
    sourceUrl: sources.scad, gucRelationship: 'GUC_OWNED',
    pathwayTitles: ['GUC Career Launch', 'Startup Funding, Pitching & Incubators'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'] },
  },
  {
    title: 'ECPC / ICPC Collegiate Programming Contest (GUC Track)', type: 'COMPETITION', country: 'Egypt', city: 'Cairo / Alexandria',
    workMode: 'ON_SITE', stage: 'DURING_STUDY', fundingType: 'UNSPECIFIED', estimatedWeeklyHours: 6,
    industries: ['Competitive Programming', 'Algorithms'],
    scadSource: 'GUC MET & ICPC',
    entryExpectations: 'Teams of 3 undergraduate students with strong Data Structures & Algorithms problem-solving skills.',
    applicationInstructions: 'Join GUC ACM / competitive programming training sessions and register through the official ICPC portal during the ECPC season.',
    summary: 'Represent GUC in the Egyptian Collegiate Programming Contest (ECPC) — the official regional qualifier for the ICPC World Finals, prized by top tech employers for algorithmic mastery.',
    sourceUrl: sources.icpc, gucRelationship: 'FACULTY_SPONSORED',
    applicationDeadline: daysFromNow(90), expiresAt: daysFromNow(91),
    pathwayTitles: ['Software Engineering & Backend Systems', 'Startup & Entrepreneurship Exploration', 'GUC Career Launch'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 2, eligibleMajors: ['MET', 'IET', 'BI'], requiredCompetencyKeys: ['SOFTWARE_ENGINEERING'] },
  },
  {
    title: 'IEEE RAS Egypt: Robotics & Autonomous Systems Challenge', type: 'COMPETITION', country: 'Egypt', city: 'Cairo',
    workMode: 'HYBRID', stage: 'DURING_STUDY', fundingType: 'UNSPECIFIED', estimatedWeeklyHours: 8,
    industries: ['Robotics', 'Embedded AI'],
    scadSource: 'IEEE RAS Egypt Chapter',
    entryExpectations: 'Engineering and CS undergraduate teams interested in autonomous robotics, perception, and embedded control.',
    applicationInstructions: 'Follow IEEE Robotics & Automation Society (RAS) Egypt Chapter calls (chaired at GUC) to register your student team.',
    summary: 'Build and showcase autonomous robotic systems alongside Egyptian and regional student engineering teams, mentored by IEEE RAS academic and industry experts.',
    sourceUrl: sources.ieeeRas, gucRelationship: 'GUC_PARTNER',
    applicationDeadline: daysFromNow(100), expiresAt: daysFromNow(101),
    pathwayTitles: ['Embedded Systems, Robotics & IoT Career', 'Startup & Entrepreneurship Exploration', 'Research & Bachelor Thesis in Germany', 'Applied AI, Robotics & Systems Research'],
    eligibilityRules: { studentTypes: ['NORMAL', 'ADVISING'], minimumSemester: 3, eligibleMajors: ['MET', 'IET', 'EMS'] },
  },
];

// Starter course -> competency mappings so existing MET students get instant skill matching
const starterCourseMappings = [
  ['CSEN301', 'SOFTWARE_ENGINEERING'],
  ['CSEN401', 'SOFTWARE_ENGINEERING'],
  ['CSEN603', 'SOFTWARE_ENGINEERING'],
  ['CSEN704', 'SOFTWARE_ENGINEERING'],
  ['CSEN501', 'AI_DATA'],
  ['CSEN604', 'AI_DATA'],
  ['MATH401', 'AI_DATA'],
  ['DMET502', 'UI_UX_DESIGN'],
  ['DMET602', 'UI_UX_DESIGN'],
  ['CSEN503', 'CLOUD_DEVOPS'],
  ['CSEN602', 'CLOUD_DEVOPS'],
  ['CSEN703', 'CYBERSECURITY'],
  ['MNGT601', 'CAREER_READINESS'],
];

async function run() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is required. Run from /server with --env-file=.env.');
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false });
  const administrator = await User.findOne({ role: 'ADMINISTRATOR' }).select('_id').lean();
  if (!administrator) throw new Error('No administrator account exists; seed the application users first.');
  const coordinator = await User.findOne({ role: 'COORDINATOR' }).select('_id').lean();
  const now = new Date();

  for (const [key, label, description, category] of competencies) {
    await FutureCompetency.updateOne({ key }, { $set: { label, description, category, retiredAt: null } }, { upsert: true });
  }

  const pathwayByTitle = new Map();
  for (const pathway of pathways) {
    const doc = await FuturePathway.findOneAndUpdate(
      { title: pathway.title },
      { $set: { ...pathway, status: 'PUBLISHED', publishedAt: now, createdByUserId: administrator._id } },
      { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true },
    ).lean();
    pathwayByTitle.set(pathway.title, doc._id);
  }

  // Archive legacy generic placeholder cards so students see concrete programs in every tab
  await FutureOpportunity.updateMany(
    { title: { $in: LEGACY_GENERIC_TITLES } },
    { $set: { status: 'ARCHIVED' } },
  );
  // Also archive legacy renamed portal title if present
  await FutureOpportunity.updateOne(
    { title: 'SCAD Career Portal: Jobs & Internships' },
    { $set: { status: 'ARCHIVED' } },
  );

  for (const { pathwayTitles, ...opportunity } of opportunities) {
    const pathwayIds = (pathwayTitles ?? []).map((title) => pathwayByTitle.get(title)).filter(Boolean);
    await FutureOpportunity.updateOne(
      { title: opportunity.title },
      {
        $set: {
          ...opportunity,
          pathwayIds,
          status: opportunity.status ?? 'PUBLISHED',
          publishedAt: opportunity.status === 'ARCHIVED' ? null : now,
          lastVerifiedAt: now,
          lastVerifiedByUserId: administrator._id,
          createdByUserId: administrator._id,
        },
      },
      { upsert: true, setDefaultsOnInsert: true },
    );
  }

  let mappedCoursesCount = 0;
  const mapperUserId = coordinator?._id ?? administrator._id;
  for (const [courseCode, competencyKey] of starterCourseMappings) {
    const course = await Course.findOne({ courseCode }).select('_id').lean();
    if (!course) continue;
    await CourseCompetencyMap.updateOne(
      { courseId: course._id, competencyKey },
      { $set: { courseId: course._id, competencyKey, mappedByUserId: mapperUserId, retiredAt: null } },
      { upsert: true },
    );
    mappedCoursesCount += 1;
  }

  console.log(JSON.stringify({
    competencies: competencies.length,
    pathways: pathways.length,
    opportunities: opportunities.length,
    mappedCoursesCount,
    verifiedAt: now.toISOString(),
  }));
}

run().finally(() => mongoose.disconnect());

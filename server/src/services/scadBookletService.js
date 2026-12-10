import zlib from 'node:zlib';

const DEFAULT_SCAD_PORTAL_URL = 'https://jobfair.guc.edu.eg/en/students-page';

const FACULTY_GROUPS = {
  MET: ['MET', 'CS', 'CSEN', 'DMET', 'COMPUTER SCIENCE', 'MEDIA ENGINEERING', 'MEDIA ENGINEERING & TECHNOLOGY', 'MEDIA ENGINEERING TECHNOLOGY'],
  IET: ['IET', 'NETW', 'COMM', 'ELCT', 'INFORMATION ENGINEERING', 'INFORMATION ENGINEERING & TECHNOLOGY', 'INFORMATION ENGINEERING TECHNOLOGY'],
  EMS: ['EMS', 'MECH', 'MCTR', 'PROD', 'MATERIALS', 'MECHATRONICS', 'ENGINEERING & MATERIALS SCIENCES', 'ENGINEERING AND MATERIALS SCIENCES'],
  ARCH: ['ARCH', 'ARCHITECTURE', 'ARCHITECTURE ENGINEERING'],
  CIVIL: ['CIVIL', 'CIVIL ENGINEERING'],
  AA: ['AA', 'APPLIED ARTS', 'APPLIED SCIENCES AND ARTS', 'GRAPHIC DESIGN', 'PRODUCT DESIGN', 'MEDIA DESIGN'],
  BI: ['BI', 'BUSINESS INFORMATICS'],
  MGT: ['MGT', 'MANAGEMENT', 'MANAGEMENT TECHNOLOGY', 'GENERAL MANAGEMENT', 'FINANCE', 'MARKETING', 'IB'],
  PH_BIO: ['PH & BIO', 'PH&BIO', 'PH', 'PHARMACY', 'PHARMACY & BIOTECHNOLOGY', 'BIOTECHNOLOGY', 'BIO'],
  LAW: ['LAW', 'LAW & LEGAL STUDIES', 'LEGAL STUDIES'],
};

const ENGINEERING_FACULTIES = new Set(['MET', 'IET', 'EMS', 'ARCH', 'CIVIL']);
const TWELVE_WEEK_FACULTIES = new Set(['MET', 'IET', 'EMS', 'ARCH', 'CIVIL', 'AA']);
const BACHELOR_FULL_TIME_FACULTIES = new Set(['MET', 'IET', 'EMS', 'ARCH', 'CIVIL', 'BI', 'AA']);

const normalizeToken = (value) => String(value ?? '').trim().toUpperCase().replace(/\s+/g, ' ');

export function resolveCanonicalFaculty(rawValue) {
  const token = normalizeToken(rawValue);
  if (!token) return null;
  for (const [canonical, aliases] of Object.entries(FACULTY_GROUPS)) {
    if (aliases.includes(token)) return canonical;
  }
  if (token.includes('MEDIA ENGINEERING') || token.includes('COMPUTER SCIENCE')) return 'MET';
  if (token.includes('INFORMATION ENGINEERING')) return 'IET';
  if (token.includes('MATERIALS') || token.includes('MECHATRONICS')) return 'EMS';
  if (token.includes('ARCHITECTURE')) return 'ARCH';
  if (token.includes('CIVIL')) return 'CIVIL';
  if (token.includes('APPLIED')) return 'AA';
  if (token.includes('BUSINESS INFORMATICS')) return 'BI';
  if (token.includes('MANAGEMENT')) return 'MGT';
  if (token.includes('PHARMACY') || token.includes('BIOTECH')) return 'PH_BIO';
  if (token.includes('LAW') || token.includes('LEGAL')) return 'LAW';
  return token;
}

export function matchesFacultyOrMajor(eligibleMajors, student) {
  const rules = (eligibleMajors ?? []).map(normalizeToken).filter(Boolean);
  if (!rules.length) return { matched: true, via: 'OPEN', missingProfile: false };
  if (rules.some((item) => item === 'ALL' || item === 'ALL MAJORS' || item === 'ALL FACULTIES')) {
    return { matched: true, via: 'ALL_MAJORS', missingProfile: false };
  }

  const studentMajor = normalizeToken(student?.major);
  const studentFaculty = normalizeToken(student?.faculty);
  if (!studentMajor && !studentFaculty) {
    return { matched: false, via: null, missingProfile: true };
  }

  const canonicalStudentFaculty = resolveCanonicalFaculty(studentFaculty || studentMajor);

  for (const rule of rules) {
    if (studentMajor && rule === studentMajor) {
      return { matched: true, via: `major (${student.major})`, missingProfile: false };
    }
    if (studentFaculty && rule === studentFaculty) {
      return { matched: true, via: `faculty (${student.faculty})`, missingProfile: false };
    }
    if (rule === 'ENG' || rule === 'ENGINEERING' || rule === 'FACULTIES OF ENGINEERING') {
      if (canonicalStudentFaculty && ENGINEERING_FACULTIES.has(canonicalStudentFaculty)) {
        return { matched: true, via: `engineering faculty (${student.faculty || student.major})`, missingProfile: false };
      }
    }
    // Only expand faculty-level rules (e.g. 'MET' or 'PH & BIO') so specific sub-majors like 'CS' vs 'DMET' stay distinct
    const canonicalRule = resolveCanonicalFaculty(rule);
    const isFacultyLevelRule = canonicalRule && (
      rule === canonicalRule
      || rule === 'PH & BIO'
      || rule === 'PH&BIO'
      || rule.includes('ENGINEERING')
      || rule.includes('MANAGEMENT')
      || rule.includes('APPLIED')
      || rule.includes('INFORMATICS')
      || rule.includes('PHARMACY')
      || rule.includes('LAW')
    );
    if (isFacultyLevelRule && canonicalStudentFaculty && canonicalRule === canonicalStudentFaculty) {
      return { matched: true, via: `faculty (${student.faculty || canonicalStudentFaculty})`, missingProfile: false };
    }
  }

  return { matched: false, via: null, missingProfile: false };
}

export function getFacultyScadRequirement(facultyOrMajor) {
  const canonical = resolveCanonicalFaculty(facultyOrMajor);
  const isTwelveWeeks = !canonical || TWELVE_WEEK_FACULTIES.has(canonical);
  const displayFaculty = canonical === 'PH_BIO' ? 'PH & BIO' : (canonical ?? String(facultyOrMajor ?? 'MET'));
  const isEngineering = canonical ? ENGINEERING_FACULTIES.has(canonical) : true;
  const bachelorFullTimeAllowed = canonical ? BACHELOR_FULL_TIME_FACULTIES.has(canonical) : true;

  if (isTwelveWeeks) {
    return {
      facultyCode: displayFaculty,
      requiredWeeks: 12,
      minConsecutiveWeeks: 4,
      petroleumExceptionWeeks: isEngineering ? 2 : null,
      bachelorFullTimeAllowed,
      splitRule: isEngineering
        ? '12 weeks total — at least 4 consecutive weeks per internship (2 weeks allowed only for petroleum-sector Engineering internships).'
        : '12 weeks total — at least 4 consecutive weeks per internship to be counted.',
    };
  }

  return {
    facultyCode: displayFaculty,
    requiredWeeks: 6,
    minConsecutiveWeeks: 2,
    petroleumExceptionWeeks: null,
    bachelorFullTimeAllowed,
    splitRule: '6 weeks total — either 6 consecutive weeks, or split into 4 consecutive weeks + 2 consecutive weeks (in either order).',
  };
}

export function evaluateScadInternshipEligibility({
  faculty,
  currentSemester,
  activityKind = 'PRACTICAL_WORK',
  workArrangement = 'FULL_TIME',
  timing = 'SUMMER_VACATION',
  durationWeeks = null,
  consecutiveHours = null,
  weeklyHours = null,
  daysPerWeek = null,
  hoursPerDay = null,
  isPetroleumEngineering = false,
  relatedToField = true,
  hasCoursesDuringBachelor = false,
}) {
  const req = getFacultyScadRequirement(faculty);
  const reasons = [];
  const warnings = [];
  const blockingReasons = [];

  if (!relatedToField) {
    blockingReasons.push('SCAD requires the internship to be directly related to your field of study.');
  }

  if (activityKind !== 'PRACTICAL_WORK') {
    const labels = {
      TRAINING_COURSE: 'Training and courses do not count as an internship.',
      TEACHING: 'Teaching activities do not count as an internship.',
      JOB_SHADOWING: 'Job shadowing (with no technical implementation of what you learned) does not count as an internship.',
      LECTURE_BASED: 'Lecture-based internships are rejected by SCAD.',
    };
    blockingReasons.push(labels[activityKind] ?? 'Only practical work experience counts toward your obligatory GUC internship.');
  }

  let effectiveWeeks = durationWeeks != null ? Number(durationWeeks) : null;
  if (workArrangement === 'PART_TIME' && consecutiveHours != null && Number(consecutiveHours) > 0) {
    // Official SCAD rule: Every 120 consecutive hours counts as 1 month (4 weeks)
    const hoursWeeks = Math.floor((Number(consecutiveHours) / 120) * 4);
    reasons.push(`${consecutiveHours} consecutive hours converts to ~${hoursWeeks} weeks under SCAD’s 120 consecutive hours = 1 month rule.`);
    if (effectiveWeeks == null) effectiveWeeks = hoursWeeks;
  }

  if (workArrangement === 'FULL_TIME') {
    if (timing === 'PARALLEL_SEMESTER') {
      blockingReasons.push('Full-time internships are NOT accepted parallel to a regular academic semester.');
    } else if (timing === 'BACHELOR_SEMESTER') {
      if (!req.bachelorFullTimeAllowed) {
        blockingReasons.push(`Parallel full-time internships during a Bachelor semester are only accommodated for ENG, BI, and AA faculties (not ${req.facultyCode}).`);
      } else if (hasCoursesDuringBachelor) {
        blockingReasons.push('Parallel full-time internships during a Bachelor semester are only accepted if NO courses are included.');
      } else {
        reasons.push('Allowed during your Bachelor semester because no regular courses are included.');
      }
    } else {
      reasons.push('Summer / mid-year recess is accepted for full-time internships (note: two parallel full-time internships are not allowed, and duration stops the day before tutorials start).');
    }

    if (daysPerWeek != null && Number(daysPerWeek) < 5) {
      blockingReasons.push(`Full-time internships require 5 working days/week (entered: ${daysPerWeek} days/week).`);
    }
    if (hoursPerDay != null && (Number(hoursPerDay) < 6 || Number(hoursPerDay) > 8)) {
      warnings.push(`SCAD defines full-time working hours as 6–8 hours/day (FAQ states 8 hrs/day); confirm your ${hoursPerDay} hrs/day schedule with scad@guc.edu.eg.`);
    }
  } else {
    // Part-time / project-based / freelance
    if ((timing === 'PARALLEL_SEMESTER' || timing === 'BACHELOR_SEMESTER') && weeklyHours != null && Number(weeklyHours) > 20) {
      blockingReasons.push(`Part-time internships parallel to the academic year are capped at 20 hours/week (entered: ${weeklyHours} hrs/week).`);
    } else if (timing === 'PARALLEL_SEMESTER') {
      warnings.push('Part-time internships parallel to the semester are allowed up to 20 hrs/week; SCAD may request extra supporting documents.');
    }
    if (consecutiveHours != null && Number(consecutiveHours) < 120 && (effectiveWeeks == null || effectiveWeeks < req.minConsecutiveWeeks)) {
      warnings.push('For part-time/project-based internships, every 120 consecutive hours counts as one month (4 weeks).');
    }
  }

  const minAllowedWeeks = (isPetroleumEngineering && req.petroleumExceptionWeeks)
    ? req.petroleumExceptionWeeks
    : req.minConsecutiveWeeks;

  if (effectiveWeeks != null) {
    if (effectiveWeeks < minAllowedWeeks) {
      blockingReasons.push(
        `Duration (${effectiveWeeks} week${effectiveWeeks === 1 ? '' : 's'}) is below the minimum ${minAllowedWeeks} consecutive weeks required per internship for ${req.facultyCode}.`,
      );
    } else if (req.requiredWeeks === 6 && effectiveWeeks !== 6 && effectiveWeeks !== 4 && effectiveWeeks !== 2) {
      warnings.push(`For ${req.facultyCode}, 6 weeks may be completed as 6 consecutive weeks or split into 4 + 2 consecutive weeks.`);
    } else {
      reasons.push(`${effectiveWeeks} consecutive weeks meets the ${minAllowedWeeks}-week minimum toward your ${req.requiredWeeks}-week ${req.facultyCode} requirement.`);
    }
  } else {
    warnings.push('Enter duration in weeks (or consecutive hours for part-time) to verify minimum consecutive duration.');
  }

  const postSemester4 = currentSemester != null ? Number(currentSemester) > 4 : null;
  let verdict = 'COUNTS';
  if (blockingReasons.length > 0) {
    verdict = 'NOT_COUNTED';
  } else if (postSemester4 === false) {
    verdict = 'EXPERIENCE_ONLY';
    warnings.unshift(`You are currently in Semester ${currentSemester}. You may still do this internship for experience, but SCAD only counts internships toward your obligatory ${req.requiredWeeks}-week requirement after finalizing the 4th semester.`);
  } else if (warnings.length > 0) {
    verdict = 'COUNTS_WITH_CONDITIONS';
  }

  return {
    verdict,
    facultyRequirement: req,
    countedWeeksEstimate: verdict === 'NOT_COUNTED' || verdict === 'EXPERIENCE_ONLY' ? 0 : effectiveWeeks,
    blockingReasons,
    reasons,
    warnings,
  };
}

export function assessOpportunityScadCredit(opportunity, student) {
  if (!opportunity || !['INTERNSHIP', 'PART_TIME_JOB'].includes(opportunity.type)) {
    return {
      status: 'NOT_APPLICABLE',
      badge: null,
      summary: null,
      notes: [],
    };
  }

  const req = getFacultyScadRequirement(student?.faculty || student?.major);
  const notes = [];
  const semester = student?.currentSemester ?? null;
  const weeks = opportunity.durationWeeks ?? null;
  const hours = opportunity.estimatedWeeklyHours ?? null;

  if (semester != null && semester <= 4) {
    notes.push(`You are in Semester ${semester}: you can apply for experience, but SCAD only counts credit toward your ${req.requiredWeeks}-week ${req.facultyCode} requirement after finalizing Semester 4.`);
    return {
      status: 'EXPERIENCE_ONLY',
      badge: 'Experience only (pre-Sem 5)',
      summary: `Great experience, but SCAD credit counts only after finalizing Semester 4.`,
      notes,
    };
  }

  if (weeks != null && weeks < req.minConsecutiveWeeks) {
    notes.push(`Listed duration (${weeks} wks) is below the ${req.minConsecutiveWeeks}-week consecutive minimum per internship for ${req.facultyCode}.`);
    return {
      status: 'CHECK_CONDITIONS',
      badge: `Short for ${req.facultyCode} (${weeks}w < ${req.minConsecutiveWeeks}w min)`,
      summary: `Below the ${req.minConsecutiveWeeks}-week consecutive minimum for ${req.facultyCode} SCAD credit.`,
      notes,
    };
  }

  if (hours != null && hours >= 30) {
    notes.push(`Full-time commitment (~${hours} hrs/wk): accepted by SCAD during summer/mid-year recess (or a course-free Bachelor semester for ENG/BI/AA), NOT parallel to a regular semester.`);
  } else if (hours != null && hours <= 20) {
    notes.push(`Part-time commitment (~${hours} hrs/wk): within SCAD’s 20 hrs/wk cap for term-time internships (120 consecutive hrs = 1 month).`);
  }

  if (weeks != null) {
    notes.push(`Meets the ${req.minConsecutiveWeeks}-week consecutive minimum toward your ${req.requiredWeeks}-week ${req.facultyCode} requirement (${weeks} wks listed).`);
    return {
      status: 'COUNTS',
      badge: `SCAD-countable (${weeks}w / ${req.requiredWeeks}w)`,
      summary: `Eligible to count toward your ${req.requiredWeeks}-week ${req.facultyCode} SCAD internship requirement (confirm final approval with SCAD).`,
      notes,
    };
  }

  notes.push(`Verify duration (min. ${req.minConsecutiveWeeks} consecutive weeks for ${req.facultyCode}) and practical work nature with the employer and SCAD.`);
  return {
    status: 'CHECK_CONDITIONS',
    badge: `Confirm SCAD weeks (${req.requiredWeeks}w req)`,
    summary: `Confirm duration (≥ ${req.minConsecutiveWeeks} consecutive weeks) and practical work conditions under SCAD guidelines.`,
    notes,
  };
}

export const SCAD_GUIDELINES = {
  contactEmail: 'scad@guc.edu.eg',
  portalUrl: DEFAULT_SCAD_PORTAL_URL,
  generalRules: [
    'The internship program is obligatory and part of the GUC curriculum.',
    'The internship must be directly related to your field of study.',
    'All students become eligible to count internships only after finalizing the 4th semester.',
    'Only practical work experience counts — training, courses, teaching, lecture-based internships, and job-shadowing do NOT count.',
  ],
  workingConditions: {
    fullTime: [
      '5 working days/week, 6–8 hours/day.',
      'Not accepted parallel to a regular academic semester (except Bachelor semesters for ENG, BI, AA when no courses are included).',
      'Two parallel full-time internships during summer/mid-year recess are not allowed.',
      'If a summer full-time internship overlaps with the start of tutorials, duration counts only until the day before tutorials start.',
    ],
    partTime: [
      'Working days and hours depend on the employer and job nature.',
      'Maximum 20 hours/week when parallel to the academic year (SCAD may request extra supporting documents).',
      'Every 120 hours conducted consecutively counts as one month (4 weeks) of internship.',
    ],
  },
  submissionChecklist: [
    {
      id: 'evaluation_form',
      title: 'Internship Evaluation Form (all fields filled)',
      detail: 'Available on GUC Intranet – SCAD folder. Parts 1 & 3 are completed by the student; Part 2 is completed by the company supervisor.',
    },
    {
      id: 'internship_report',
      title: 'Internship Report (included with Evaluation Form)',
      detail: 'Must follow SCAD internship report guidelines with clear, original technical tasks (copied or unclear reports are rejected).',
    },
    {
      id: 'stamp_or_proof',
      title: 'Signature & Company Stamp — OR Official Proof',
      detail: 'If the Evaluation Form is not signed & stamped, attach either an Official Stamped Company Certificate OR a screenshot of a direct supervisor email sent from the company domain stating your Name, GUC ID, Start/End dates, Days/week, and Hours/day.',
    },
    {
      id: 'bsc_abroad_letter',
      title: 'BSc Thesis Abroad Extra Letter (if applicable)',
      detail: 'If you exceeded 3 months of BSc thesis abroad and completed an internship during the extra period, attach a stamped supervisor letter stating both the full bachelor stay dates and internship dates.',
    },
    {
      id: 'compiled_pdf',
      title: 'Compile into ONE PDF (max 10 MB) & Rename Properly',
      detail: 'Combine Evaluation Form, Report, and Certificate/Confirmation Email into a single PDF renamed with your Full Name and GUC ID No. Submit each internship as a separate application.',
    },
  ],
  submissionCycles: [
    { cycle: 'March Cycle', note: 'Regular academic-year submission window.' },
    { cycle: 'July Cycle', note: 'Mid-year / spring completion submission window.' },
    { cycle: 'September Cycle', note: 'Post-summer submission window.' },
    { cycle: 'February Speedup Cycle', note: 'For graduating seniors (or Master’s applicants requesting expected graduation date via scad@guc.edu.eg).' },
  ],
  rejectionReasons: [
    'Internship not related to your educational background',
    'Job shadowing, teaching, training, courses, or lecture-based internships',
    'Performed before finalizing the 4th semester',
    'Short duration or insufficient part-time hours/days',
    'Report incompatible with guidelines, unclear tasks, or copied report',
    'Missing stamp, certificate, or supervisor signature / unclear working conditions / fraud',
  ],
  supportLetterRules: [
    'Issued upon student request (either company-specific or generic).',
    'Issued only for students with remaining obligatory internship weeks (not senior graduating students).',
    'Check the SCAD folder on the GUC Intranet for the issuance process.',
  ],
};

export const SCAD_FAQS = [
  {
    q: 'What is the required duration of internship?',
    a: 'Engineering (MET, IET, EMS, CIVIL, ARCH) and Applied Arts (AA) require 12 weeks total with a minimum of 4 consecutive weeks per internship (2 weeks allowed only for petroleum-sector Engineering). Pharmacy & Biotech, Management, Business Informatics, and Law require 6 weeks total (6 consecutive weeks or split 4 + 2 weeks).',
  },
  {
    q: 'When are internships counted toward graduation?',
    a: 'Internships are counted only after finalizing the 4th semester. You may still complete an internship earlier for career experience, but it will not count toward your required duration.',
  },
  {
    q: 'Do completed internships expire before submission?',
    a: 'No — internships do not expire, so you can submit an internship you performed last year. However, submitting in the nearest cycle (March, July, or September) is recommended so you receive any modification feedback early.',
  },
  {
    q: 'What if I need to resubmit missing documents?',
    a: 'You must re-upload ALL documents together (Evaluation Form, Internship Report, and Certificate/Confirmation Email) compiled in one PDF (≤ 10 MB) during the next submission cycle.',
  },
  {
    q: 'What if I need an expected graduation date for a Master’s application?',
    a: 'Approach Student Affairs first. If your internship is not yet cleared on the system, email scad@guc.edu.eg with your Name, Student ID, Faculty, and the Master’s application link highlighting the deadline to trigger the speedup process.',
  },
  {
    q: 'Can I request a support letter to a company?',
    a: 'Yes — SCAD issues company-specific or generic support letters upon request for students who still have remaining required internship weeks (not senior graduating students).',
  },
];

// ─── Pure-Node PDF Text Extractor & SCAD Booklet Parser ───────────────────────

export function extractPdfTextPages(buffer) {
  const raw = buffer.toString('latin1');
  const objRegex = /(\d+)\s+(\d+)\s+obj\b([\s\S]*?)endobj/g;
  const objects = new Map();
  let match;
  while ((match = objRegex.exec(raw)) !== null) {
    objects.set(`${match[1]} ${match[2]}`, match[3]);
  }

  function decodeStream(body) {
    const streamIdx = body.indexOf('stream');
    if (streamIdx === -1) return null;
    let start = streamIdx + 6;
    if (body[start] === '\r' && body[start + 1] === '\n') start += 2;
    else if (body[start] === '\n' || body[start] === '\r') start += 1;
    const end = body.lastIndexOf('endstream');
    if (end === -1 || end <= start) return null;
    const slice = Buffer.from(body.slice(start, end), 'latin1');
    if (/\/FlateDecode\b/.test(body.slice(0, streamIdx))) {
      try {
        return zlib.inflateSync(slice).toString('latin1');
      } catch {
        try {
          return zlib.inflateRawSync(slice).toString('latin1');
        } catch {
          return null;
        }
      }
    }
    return slice.toString('latin1');
  }

  const globalCmap = new Map();
  for (const [, body] of objects) {
    const decoded = decodeStream(body);
    if (!decoded || !decoded.includes('begincmap')) continue;
    for (const block of decoded.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
      for (const pair of block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) {
        let str = '';
        for (let i = 0; i < pair[2].length; i += 4) {
          str += String.fromCharCode(parseInt(pair[2].slice(i, i + 4), 16));
        }
        globalCmap.set(pair[1].toUpperCase(), str);
      }
    }
    for (const block of decoded.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
      for (const range of block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) {
        const startCode = parseInt(range[1], 16);
        const endCode = parseInt(range[2], 16);
        let dstCode = parseInt(range[3], 16);
        const width = range[1].length;
        for (let code = startCode; code <= endCode && code - startCode < 512; code += 1) {
          globalCmap.set(code.toString(16).toUpperCase().padStart(width, '0'), String.fromCharCode(dstCode));
          dstCode += 1;
        }
      }
    }
  }

  function decodeLiteral(str) {
    let out = '';
    for (let i = 0; i < str.length; i += 1) {
      if (str[i] === '\\') {
        const next = str[++i];
        if (next === 'n') out += '\n';
        else if (next === 'r') out += '\r';
        else if (next === 't') out += '\t';
        else if (next >= '0' && next <= '7') {
          let oct = next;
          if (str[i + 1] >= '0' && str[i + 1] <= '7') oct += str[++i];
          if (str[i + 1] >= '0' && str[i + 1] <= '7') oct += str[++i];
          out += String.fromCharCode(parseInt(oct, 8));
        } else if (next !== '\n' && next !== '\r') {
          out += next ?? '';
        }
      } else {
        out += str[i];
      }
    }
    return out;
  }

  function decodeHex(hex) {
    const clean = hex.replace(/\s+/g, '').toUpperCase();
    if (clean.length % 4 === 0 && globalCmap.size > 0) {
      let out = '';
      let hits = 0;
      for (let i = 0; i < clean.length; i += 4) {
        const chunk = clean.slice(i, i + 4);
        if (globalCmap.has(chunk)) { out += globalCmap.get(chunk); hits += 1; }
        else out += String.fromCharCode(parseInt(chunk, 16));
      }
      if (hits > 0) return out;
    }
    let out = '';
    for (let i = 0; i < clean.length; i += 2) {
      const chunk = clean.slice(i, i + 2);
      out += globalCmap.get(chunk) ?? String.fromCharCode(parseInt(chunk, 16));
    }
    return out;
  }

  const pages = [];
  for (const [, body] of objects) {
    if (!/\/Type\s*\/Page\b/.test(body) || /\/Type\s*\/Pages\b/.test(body)) continue;
    const refs = [];
    const arrMatch = body.match(/\/Contents\s*\[([\s\S]*?)\]/);
    if (arrMatch) {
      for (const ref of arrMatch[1].matchAll(/(\d+\s+\d+)\s+R/g)) refs.push(ref[1]);
    } else {
      const single = body.match(/\/Contents\s+(\d+\s+\d+)\s+R/);
      if (single) refs.push(single[1]);
    }
    let pageText = '';
    for (const ref of refs) {
      const contentBody = objects.get(ref);
      if (!contentBody) continue;
      const stream = decodeStream(contentBody);
      if (!stream) continue;
      for (const bt of stream.matchAll(/BT([\s\S]*?)ET/g)) {
        const tokenRe = /\((?:\\.|[^\\)])*\)|<[0-9A-Fa-f\s]+>|\[(?:[^[\]]|\((?:\\.|[^\\)])*\))*\]\s*TJ|T\*|Td|TD/g;
        let line = '';
        for (const tok of bt[1].matchAll(tokenRe)) {
          const val = tok[0];
          if (val.endsWith('TJ')) {
            for (const item of val.matchAll(/\((?:\\.|[^\\)])*\)|<[0-9A-Fa-f\s]+>|-?\d+(?:\.\d+)?/g)) {
              const part = item[0];
              if (part.startsWith('(')) line += decodeLiteral(part.slice(1, -1));
              else if (part.startsWith('<')) line += decodeHex(part.slice(1, -1));
              else if (Number(part) < -180) line += ' ';
            }
          } else if (val.startsWith('(')) {
            line += decodeLiteral(val.slice(1, -1));
          } else if (val.startsWith('<')) {
            line += decodeHex(val.slice(1, -1));
          } else if (val === 'T*' || val === 'Td' || val === 'TD') {
            if (line && !line.endsWith('\n')) line += '\n';
          }
        }
        if (line.trim()) pageText += `${line.trim()}\n`;
      }
    }
    if (pageText.trim()) pages.push(pageText.trim());
  }
  return pages;
}

// Only genuine language conditions belong in languageRequirement. Raw SCAD
// "Qualifications" prose is already stored in entryExpectations.
function extractLanguageRequirement(rawText) {
  const text = String(rawText ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  const found = [];
  if (/\b(fluent|proficien\w*|good|excellent|strong)?\s*(in\s+)?english\b/i.test(text)) found.push('English');
  if (/\bgerman\b|\bdeutsch\b/i.test(text)) found.push('German');
  if (/\bfrench\b/i.test(text)) found.push('French');
  if (/\barabic\b/i.test(text)) found.push('Arabic');
  if (!found.length) return null;
  return `${found.join(' & ')} language skills mentioned in listing`.slice(0, 115);
}

function normalizeUrl(candidate) {
  const raw = String(candidate ?? '').trim();
  if (!raw) return null;
  const urlMatch = raw.match(/https?:\/\/[^\s"'<>]+/i);
  if (urlMatch) {
    try { return new URL(urlMatch[0].replace(/[.,;)]+$/, '')).toString(); } catch { /* fallback */ }
  }
  const domainMatch = raw.match(/\b((?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s"'<>]*)?)\b/i);
  if (domainMatch && !domainMatch[1].includes('@')) {
    try { return new URL(`https://${domainMatch[1].replace(/[.,;)]+$/, '')}`).toString(); } catch { /* fallback */ }
  }
  return null;
}

function parseEligibleMajors(rawMajors) {
  const text = String(rawMajors ?? '').trim();
  if (!text || /all\s*majors|all\s*faculties|any\s*major/i.test(text)) return [];
  const found = new Set();
  const patterns = [
    ['MET', /\bMET\b|Media\s+Engineering|Computer\s+Science|\bCSEN\b|\bDMET\b/i],
    ['IET', /\bIET\b|Information\s+Engineering/i],
    ['BI', /\bBI\b|Business\s+Informatics/i],
    ['MGT', /\bMGT\b|Management\s+Technology|Business\s+Administration|\bManagement\b/i],
    ['EMS', /\bEMS\b|Materials\s+Sciences|Mechatronics|Mechanical\s+Engineering/i],
    ['AA', /\bAA\b|Applied\s+Arts|Applied\s+Sciences/i],
    ['PH & BIO', /\bPH\s*&\s*BIO\b|\bPharmacy\b|\bBiotechnology\b/i],
    ['LAW', /\bLAW\b|Legal\s+Studies/i],
    ['ARCH', /\bARCH\b|Architecture/i],
    ['CIVIL', /\bCIVIL\b/i],
  ];
  for (const [code, regex] of patterns) {
    if (regex.test(text)) found.add(code);
  }
  return [...found];
}

function parseSemesterRange(targetText) {
  const text = String(targetText ?? '');
  const semesters = [];
  for (const m of text.matchAll(/(\d{1,2})(?:st|nd|rd|th)?\s*sem(?:ester)?/gi)) {
    const val = Number(m[1]);
    if (val >= 1 && val <= 10) semesters.push(val);
  }
  const yearToSemRange = { 1: [1, 2], 2: [3, 4], 3: [5, 6], 4: [7, 8], 5: [9, 10] };
  for (const m of text.matchAll(/(\d)(?:st|nd|rd|th)\s*year/gi)) {
    const pair = yearToSemRange[Number(m[1])];
    if (pair) semesters.push(...pair);
  }
  if (!semesters.length) return { minimumSemester: null, maximumSemester: null };
  return { minimumSemester: Math.min(...semesters), maximumSemester: Math.max(...semesters) };
}

function parseDurationWeeks(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return null;
  // Ignore Excel serial dates like "46120" or month-corrupted cells like "8-Jun"
  if (/^\d{5,}$/.test(text) || /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/i.test(text)) return null;
  const monthMatch = text.match(/(\d+)\s*month/i);
  const weekNums = [...text.matchAll(/\b(\d{1,2})\b/g)].map((m) => Number(m[1])).filter((n) => n >= 1 && n <= 30);
  if (weekNums.length) return Math.min(...weekNums);
  if (monthMatch) return Math.min(24, Number(monthMatch[1]) * 4);
  return null;
}

function parseBookletDate(raw) {
  const text = String(raw ?? '').trim();
  const m = text.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day, 23, 59, 0));
  return Number.isNaN(d.getTime()) ? null : d;
}

function inferCompetencies(text, availableKeys) {
  const pool = new Set(availableKeys ?? []);
  const hay = String(text ?? '');
  const hints = [
    ['SOFTWARE_ENGINEERING', /\b(software|flutter|react|angular|node|java|python|backend|frontend|full[- ]?stack|mobile|developer|qa|testing|android|ios|crm|\.net|programming)\b/i],
    ['AI_DATA', /\b(ai|machine learning|data science|data analyst|analytics|sql|power bi|tableau|nlp|deep learning)\b/i],
    ['UI_UX_DESIGN', /\b(ui\/ux|figma|photoshop|illustrator|wireframe|prototype|product design|visual design)\b/i],
    ['CYBERSECURITY', /\b(cyber ?security|it audit|penetration|security|network security|soc)\b/i],
    ['CLOUD_DEVOPS', /\b(devops|aws|azure|gcp|docker|kubernetes|ci\/cd|cloud|linux|terraform)\b/i],
    ['INDUSTRIAL_EXPERIENCE', /\b(intern|internship|practical|hands-on|engineering|production|operations)\b/i],
    ['CAREER_READINESS', /\b(teamwork|communication|analytical|problem[- ]solving|presentation)\b/i],
  ];
  const matched = [];
  for (const [key, regex] of hints) {
    if (regex.test(hay) && (pool.size === 0 || pool.has(key))) matched.push(key);
  }
  return matched.slice(0, 4);
}

const SUMMER_LABELS = [
  'Company Name', 'Industry', 'Website', 'Internship Title', 'Dep.', 'Job Description',
  'Qualifications', 'Required Major', 'Target Group', 'Type', 'Work Days', 'Work Hours',
  'Location', 'Transportation', 'Comp.', 'Duration in weeks', 'Start Date', 'Deadline', 'How to apply',
];

function parseSummerBookletText(fullText, bookletName, availableCompetencyKeys) {
  const blocks = fullText.split(/\n(?=Company\s*\n?\s*Name\b)/i).slice(1);
  const items = [];

  for (const rawBlock of blocks) {
    const norm = rawBlock.replace(/Company\s*\n\s*Name/i, 'Company Name');
    const fields = {};
    for (let i = 0; i < SUMMER_LABELS.length; i += 1) {
      const cur = SUMMER_LABELS[i];
      const nexts = SUMMER_LABELS.slice(i + 1).map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
      const re = new RegExp(`(?:^|\\n)${cur.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\n([\\s\\S]*?)(?=\\n(?:${nexts})\\s*(?:\\n|$)|$)`, 'i');
      const m = norm.match(re);
      if (m) fields[cur] = m[1].replace(/\s+/g, ' ').trim();
    }
    const company = fields['Company Name'];
    const role = fields['Internship Title'];
    if (!company || !role) continue;

    const eligibleMajors = parseEligibleMajors(fields['Required Major']);
    const { minimumSemester, maximumSemester } = parseSemesterRange(fields['Target Group']);
    const daysNum = Number((fields['Work Days'] ?? '').match(/\d+/)?.[0] ?? 5);
    const hoursNum = Number((fields['Work Hours'] ?? '').match(/\d+/)?.[0] ?? 8);
    const isPartTime = /part[- ]?time/i.test(fields['Type'] ?? '');
    const estimatedWeeklyHours = Math.min(60, Math.max(4, isPartTime ? Math.min(20, daysNum * hoursNum) : daysNum * hoursNum));
    const locationText = fields['Location'] ?? 'Cairo';
    const workMode = /remote/i.test(`${fields['Type'] ?? ''} ${locationText}`)
      ? 'REMOTE'
      : /hybrid/i.test(`${fields['Type'] ?? ''} ${locationText}`)
        ? 'HYBRID'
        : 'ON_SITE';
    const fundingType = /\bnot\s*paid\b|\bunpaid\b/i.test(fields['Comp.'] ?? '')
      ? 'UNPAID'
      : /\bpaid\b/i.test(fields['Comp.'] ?? '')
        ? 'PAID'
        : 'UNSPECIFIED';
    const durationWeeks = parseDurationWeeks(fields['Duration in weeks']);
    const parsedDeadline = parseBookletDate(fields['Deadline']);
    const sourceUrl = normalizeUrl(fields['How to apply']) ?? normalizeUrl(fields['Website']) ?? DEFAULT_SCAD_PORTAL_URL;
    const summaryParts = [
      fields['Job Description'] ? fields['Job Description'].slice(0, 420) : `${company} internship opportunity (${fields['Dep.'] ?? role}).`,
      fields['Target Group'] ? `Target group: ${fields['Target Group']}.` : null,
      fields['Required Major'] ? `Required majors/faculties: ${fields['Required Major']}.` : null,
      durationWeeks ? `Listed duration: ${durationWeeks} weeks.` : null,
    ].filter(Boolean);
    const title = `${company}: ${role}`.slice(0, 155);
    const competencyKeys = inferCompetencies(`${role} ${fields['Job Description'] ?? ''} ${fields['Qualifications'] ?? ''}`, availableCompetencyKeys);

    items.push({
      title,
      summary: summaryParts.join(' ').slice(0, 1150),
      type: isPartTime ? 'PART_TIME_JOB' : 'INTERNSHIP',
      gucRelationship: 'OFFICIALLY_VERIFIED',
      sourceUrl,
      country: 'Egypt',
      city: locationText.slice(0, 75),
      workMode,
      stage: minimumSemester && minimumSemester >= 7 ? 'FINAL_YEAR' : 'DURING_STUDY',
      fundingType,
      entryExpectations: (fields['Qualifications'] ?? '').slice(0, 480) || null,
      industries: fields['Industry'] ? fields['Industry'].split(/[,;/&]/).map((s) => s.trim()).filter((s) => s.length >= 2).slice(0, 4) : [],
      estimatedWeeklyHours,
      durationWeeks,
      scadSource: bookletName || 'SCAD Summer Internship Booklet',
      applicationInstructions: (fields['How to apply'] ?? '').slice(0, 300) || null,
      applicationDeadline: parsedDeadline ? parsedDeadline.toISOString() : null,
      expiresAt: parsedDeadline ? new Date(parsedDeadline.getTime() + 86400000).toISOString() : null,
      eligibilityRules: {
        minimumSemester,
        maximumSemester,
        minimumGpa: null,
        studentTypes: ['NORMAL', 'ADVISING'],
        eligibleMajors,
        requiredCompetencyKeys: competencyKeys,
        languageRequirement: extractLanguageRequirement(fields['Qualifications']),
      },
      rawMetadata: {
        company,
        requiredMajorRaw: fields['Required Major'] ?? 'All Majors',
        targetGroupRaw: fields['Target Group'] ?? 'Not specified',
      },
    });
  }
  return items;
}

function parseStartupFairBookletText(fullText, bookletName, availableCompetencyKeys) {
  const cleaned = fullText
    .replace(/P\s*a\s*g\s*e\s*\n?\s*\|\s*\n?\s*\d+/gi, '\n')
    .replace(/Some of the offered opportunities[\s\S]*?applying to any opportunity/gi, '\n');

  const items = [];
  let currentCompany = 'GUC Startup Partner';
  let currentIndustry = '';
  let currentWebsite = null;

  const segments = cleaned.split(/\n(?=J\s*O\s*B\s+T\s*I\s*T\s*L\s*E\s*:|I\s*N\s*D\s*U\s*S\s*T\s*R\s*Y\s*:)/i);
  for (const seg of segments) {
    if (/^I\s*N\s*D\s*U\s*S\s*T\s*R\s*Y\s*:/i.test(seg.trim())) {
      const indMatch = seg.match(/I\s*N\s*D\s*U\s*S\s*T\s*R\s*Y\s*:\s*([^\n]+)/i);
      if (indMatch) currentIndustry = indMatch[1].trim();
      continue;
    }
    // Check if segment ends with a new company header before next INDUSTRY
    const headerWebsite = seg.match(/([^\n]{2,70})\n(https?:\/\/[^\s\n]+)/i);
    if (!/^J\s*O\s*B\s+T\s*I\s*T\s*L\s*E\s*:/i.test(seg.trim())) {
      if (headerWebsite) {
        currentCompany = headerWebsite[1].trim();
        currentWebsite = normalizeUrl(headerWebsite[2]);
      }
      continue;
    }

    const titleMatch = seg.match(/J\s*O\s*B\s+T\s*I\s*T\s*L\s*E\s*:\s*([^\n]+)/i);
    const role = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : null;
    if (!role) continue;

    const vacancyMatch = seg.match(/Type\s+of\s+vacancy\s*:\s*([\s\S]*?)(?=\nJOB\s+DESCRIPTION|\nQUALIFICATIONS|$)/i);
    const vacancyText = vacancyMatch ? vacancyMatch[1].replace(/\s+/g, ' ').trim() : '';
    const descMatch = seg.match(/JOB\s+DESCRIPTION([\s\S]*?)(?=\nYEARS\s+OF|\nQUALIFICATIONS|\nREQUIRED\s+FACULTY|\nWORKING\s+CONDITIONS|$)/i);
    const qualMatch = seg.match(/QUALIFICATIONS([\s\S]*?)(?=\nREQUIRED\s+FACULTY|\nREQUIRED\s+SEMESTER|\nWORKING\s+CONDITIONS|\nHOW\s+TO\s+APPLY|$)/i);
    const facMatch = seg.match(/REQUIRED\s+FACULTY\s*:?([\s\S]*?)(?=\nREQUIRED\s+SEMESTER|\nWORKING\s+CONDITIONS|\nHOW\s+TO\s+APPLY|$)/i);
    const semMatch = seg.match(/REQUIRED\s+SEMESTER\s*:?([\s\S]*?)(?=\nWORKING\s+CONDITIONS|\nHOW\s+TO\s+APPLY|$)/i);
    const hoursMatch = seg.match(/Working\s+hours\s*:\s*(\d{1,2})/i);
    const daysOffMatch = seg.match(/Day\(s\)\s*off\s*:\s*(\d)/i);
    const locMatch = seg.match(/Location\s*:\s*([^\n]+)/i);
    const applyMatch = seg.match(/HOW\s+TO\s+APPLY([\s\S]*?)(?=\nDeadline\s+for\s+Application|$)/i);
    const deadlineMatch = seg.match(/Deadline\s+for\s+Application\s*:\s*([^\n]+)/i);

    const isStudentEligible = /student|intern/i.test(`${vacancyText} ${role}`);
    const eligibleMajors = parseEligibleMajors(facMatch?.[1] ?? qualMatch?.[1] ?? '');
    const { minimumSemester, maximumSemester } = parseSemesterRange(semMatch?.[1] ?? '');
    const dailyHours = hoursMatch ? Number(hoursMatch[1]) : 8;
    const workDays = daysOffMatch ? Math.max(1, 7 - Number(daysOffMatch[1])) : 5;
    const estimatedWeeklyHours = Math.min(50, dailyHours * workDays);
    const parsedDeadline = parseBookletDate(deadlineMatch?.[1] ?? '');
    const applyText = (applyMatch?.[1] ?? '').replace(/\s+/g, ' ').trim();
    const sourceUrl = normalizeUrl(applyText) ?? currentWebsite ?? DEFAULT_SCAD_PORTAL_URL;
    const descClean = (descMatch?.[1] ?? '').replace(/[•\s]+/g, ' ').trim();
    const qualClean = (qualMatch?.[1] ?? '').replace(/[•\s]+/g, ' ').trim();
    const competencyKeys = inferCompetencies(`${role} ${descClean} ${qualClean}`, availableCompetencyKeys);

    items.push({
      title: `${currentCompany}: ${role}`.slice(0, 155),
      summary: (descClean || `${currentCompany} Startup Career Fair vacancy (${vacancyText || 'Graduate / Student role'}).`).slice(0, 1150),
      type: isStudentEligible && estimatedWeeklyHours <= 25 ? 'PART_TIME_JOB' : 'INTERNSHIP',
      gucRelationship: 'OFFICIALLY_VERIFIED',
      sourceUrl,
      country: 'Egypt',
      city: (locMatch?.[1] ?? 'Cairo').replace(/\s+/g, ' ').trim().slice(0, 75),
      workMode: /remote/i.test(locMatch?.[1] ?? '') ? 'REMOTE' : /hybrid/i.test(locMatch?.[1] ?? '') ? 'HYBRID' : 'ON_SITE',
      stage: isStudentEligible ? 'DURING_STUDY' : 'AFTER_GRADUATION',
      fundingType: 'PAID',
      entryExpectations: qualClean.slice(0, 480) || null,
      industries: currentIndustry ? [currentIndustry.slice(0, 75)] : ['Startups'],
      estimatedWeeklyHours,
      durationWeeks: null,
      scadSource: bookletName || 'SCAD Startup Career Fair E-Booklet',
      applicationInstructions: applyText.slice(0, 300) || null,
      applicationDeadline: parsedDeadline ? parsedDeadline.toISOString() : null,
      expiresAt: parsedDeadline ? new Date(parsedDeadline.getTime() + 86400000).toISOString() : null,
      eligibilityRules: {
        minimumSemester: minimumSemester ?? (isStudentEligible ? 5 : 9),
        maximumSemester,
        minimumGpa: null,
        studentTypes: ['NORMAL', 'ADVISING'],
        eligibleMajors,
        requiredCompetencyKeys: competencyKeys,
        languageRequirement: extractLanguageRequirement(qualClean),
      },
      rawMetadata: {
        company: currentCompany,
        requiredMajorRaw: (facMatch?.[1] ?? '').replace(/\s+/g, ' ').trim() || 'Inferred from qualifications',
        targetGroupRaw: vacancyText || 'Not specified',
      },
    });

    if (headerWebsite) {
      currentCompany = headerWebsite[1].trim();
      currentWebsite = normalizeUrl(headerWebsite[2]);
    }
  }

  return items;
}

export function parseScadBookletText(fullText, {
  bookletName = 'SCAD Booklet',
  facultyFilter = null,
  maxItems = 25,
  extendPastDeadlinesDays = 60,
  availableCompetencyKeys = [],
} = {}) {
  const isSummerFormat = /Company\s*\n?\s*Name\b/i.test(fullText) && /Internship\s+Title/i.test(fullText);
  const format = isSummerFormat ? 'SUMMER_INTERNSHIP_BOOKLET' : 'STARTUP_CAREER_FAIR_BOOKLET';
  const rawItems = isSummerFormat
    ? parseSummerBookletText(fullText, bookletName, availableCompetencyKeys)
    : parseStartupFairBookletText(fullText, bookletName, availableCompetencyKeys);

  const normalizedFilter = facultyFilter ? resolveCanonicalFaculty(facultyFilter) : null;
  const filtered = normalizedFilter
    ? rawItems.filter((item) => {
      const majors = item.eligibilityRules?.eligibleMajors ?? [];
      if (!majors.length) return true;
      return majors.some((m) => resolveCanonicalFaculty(m) === normalizedFilter);
    })
    : rawItems;

  const now = Date.now();
  const demoDeadline = extendPastDeadlinesDays > 0
    ? new Date(now + extendPastDeadlinesDays * 86400000)
    : null;

  const seenTitles = new Set();
  const uniqueItems = [];
  for (const item of filtered) {
    const key = item.title.toLowerCase();
    if (seenTitles.has(key)) continue;
    seenTitles.add(key);

    let applicationDeadline = item.applicationDeadline;
    let expiresAt = item.expiresAt;
    if (demoDeadline && (!applicationDeadline || new Date(applicationDeadline).getTime() <= now)) {
      applicationDeadline = demoDeadline.toISOString();
      expiresAt = new Date(demoDeadline.getTime() + 86400000).toISOString();
    }
    uniqueItems.push({ ...item, applicationDeadline, expiresAt });
    if (uniqueItems.length >= maxItems) break;
  }

  return {
    format,
    totalParsed: rawItems.length,
    matchedAfterFilter: filtered.length,
    returnedCount: uniqueItems.length,
    items: uniqueItems,
  };
}

export function parseScadBookletPdfBuffer(buffer, options = {}) {
  const pages = extractPdfTextPages(buffer);
  const fullText = pages.join('\n');
  return {
    pageCount: pages.length,
    ...parseScadBookletText(fullText, options),
  };
}

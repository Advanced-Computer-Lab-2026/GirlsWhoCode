import {
  createFuturePathway,
  updateFuturePathway,
  createFutureOpportunity,
  updateFutureOpportunity,
  deleteFutureOpportunity,
  createPersonalEvidence,
  createCourseCompetencyMap,
  retireCourseCompetencyMap,
  createMilestoneCompetencyMap,
  retireMilestoneCompetencyMap,
  createFutureCompetency,
  updateFutureCompetency,
  updateStudentOpportunityTracker,
  setPathwayAdvisorSharing,
  listAdvisorSharedFutures,
  getAdvisorPathwayCourseRelevance,
  getCoordinatorPathwayCourseRelevance,
  listCoordinatorElectiveContext,
  updateStudentFuturePreferences,
  updateStudentFutureMug,
  getPrivacySafeFutureInsights,
  getStudentFutureProfile,
  listPublishedFuturePathways,
  listStudentOpportunities,
  getStudentPathwayGuidance,
  simulateStudentPathways,
  listPostgraduateRoutes,
  listPersonalEvidence,
  listFutureCatalog,
  listCoordinatorCourseMappings,
  getAcademicEvidenceMap,
  setSavedFuturePathway,
  updatePersonalEvidence,
  updateFutureResourceStatus,
  reverifyFutureOpportunity,
  getStudentScadGuide,
  checkStudentScadInternship,
  parseAdminScadBooklet,
  importAdminScadOpportunities,
} from '../services/gucFuturesService.js';

export async function listPathways(req, res, next) {
  try { return res.json({ data: await listPublishedFuturePathways() }); }
  catch (error) { return next(error); }
}

export async function getMyFutureProfile(req, res, next) {
  try { return res.json({ data: await getStudentFutureProfile(req.user.studentId) }); }
  catch (error) { return next(error); }
}

export async function savePathway(req, res, next) {
  try {
    return res.json({ data: await setSavedFuturePathway({ studentId: req.user.studentId, ...req.validated.body }) });
  } catch (error) {
    if (error.code === 'FUTURE_PATHWAY_NOT_FOUND') return res.status(404).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

export async function createPathway(req, res, next) {
  try { return res.status(201).json({ data: await createFuturePathway(req.validated.body, req.user.id) }); }
  catch (error) {
    if (error.code === 'FUTURE_COMPETENCY_NOT_FOUND') return res.status(400).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

export async function updatePathway(req, res, next) {
  try { return res.json({ data: await updateFuturePathway({ resourceId: req.validated.params.resourceId, input: req.validated.body }) }); }
  catch (error) {
    if (error.code === 'FUTURE_RESOURCE_NOT_FOUND') return res.status(404).json({ error: { code: error.code, message: error.message } });
    if (error.code === 'FUTURE_COMPETENCY_NOT_FOUND') return res.status(400).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

export async function listOpportunities(req, res, next) {
  try { return res.json({ data: await listStudentOpportunities(req.user.studentId) }); }
  catch (error) {
    if (error.code === 'STUDENT_NOT_FOUND') return res.status(404).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

export async function getPathwayGuidance(req, res, next) {
  try { return res.json({ data: await getStudentPathwayGuidance(req.user.studentId) }); }
  catch (error) {
    if (error.code === 'STUDENT_NOT_FOUND') return res.status(404).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

export async function simulatePathways(req, res, next) {
  try { return res.json({ data: await simulateStudentPathways(req.user.studentId, req.validated.body.pathwayIds) }); }
  catch (error) {
    if (error.code === 'FUTURE_PATHWAY_NOT_FOUND' || error.code === 'STUDENT_NOT_FOUND') {
      return res.status(404).json({ error: { code: error.code, message: error.message } });
    }
    return next(error);
  }
}

export async function getPostgraduateRoutes(req, res, next) {
  try { return res.json({ data: await listPostgraduateRoutes(req.user.studentId) }); }
  catch (error) {
    if (error.code === 'STUDENT_NOT_FOUND') return res.status(404).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

export async function createOpportunity(req, res, next) {
  try { return res.status(201).json({ data: await createFutureOpportunity(req.validated.body, req.user.id) }); }
  catch (error) {
    if (['FUTURE_COMPETENCY_NOT_FOUND', 'FUTURE_PATHWAY_INVALID', 'FUTURE_VALIDATION_ERROR', 'FUTURE_OPPORTUNITY_EXPIRED'].includes(error.code)) {
      return res.status(400).json({ error: { code: error.code, message: error.message } });
    }
    return next(error);
  }
}

export async function updateOpportunity(req, res, next) {
  try {
    return res.json({ data: await updateFutureOpportunity({ resourceId: req.validated.params.resourceId, input: req.validated.body, userId: req.user.id }) });
  } catch (error) {
    if (error.code === 'FUTURE_OPPORTUNITY_NOT_FOUND') return res.status(404).json({ error: { code: error.code, message: error.message } });
    if (['FUTURE_COMPETENCY_NOT_FOUND', 'FUTURE_PATHWAY_INVALID', 'FUTURE_VALIDATION_ERROR', 'FUTURE_OPPORTUNITY_EXPIRED'].includes(error.code)) {
      return res.status(400).json({ error: { code: error.code, message: error.message } });
    }
    return next(error);
  }
}

export async function removeOpportunity(req, res, next) {
  try { return res.json({ data: await deleteFutureOpportunity({ resourceId: req.validated.params.resourceId }) }); }
  catch (error) {
    if (error.code === 'FUTURE_OPPORTUNITY_NOT_FOUND') return res.status(404).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

export async function listEvidence(req, res, next) {
  try { return res.json({ data: await listPersonalEvidence(req.user.studentId) }); }
  catch (error) { return next(error); }
}

export async function createEvidence(req, res, next) {
  try { return res.status(201).json({ data: await createPersonalEvidence(req.user.studentId, req.validated.body) }); }
  catch (error) { return next(error); }
}

export async function updateEvidence(req, res, next) {
  try { return res.json({ data: await updatePersonalEvidence(req.user.studentId, req.validated.params.evidenceId, req.validated.body) }); }
  catch (error) {
    if (error.code === 'PERSONAL_EVIDENCE_NOT_FOUND') return res.status(404).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

export async function getCatalog(req, res, next) {
  try { return res.json({ data: await listFutureCatalog() }); }
  catch (error) { return next(error); }
}

export async function updateResourceStatus(req, res, next) {
  try {
    return res.json({ data: await updateFutureResourceStatus({
      kind: req.futureKind,
      resourceId: req.validated.params.resourceId,
      status: req.validated.body.status,
      userId: req.user.id,
    }) });
  } catch (error) {
    if (error.code === 'FUTURE_RESOURCE_NOT_FOUND') return res.status(404).json({ error: { code: error.code, message: error.message } });
    if (['FUTURE_STATUS_INVALID', 'FUTURE_OPPORTUNITY_EXPIRED'].includes(error.code)) {
      return res.status(400).json({ error: { code: error.code, message: error.message } });
    }
    return next(error);
  }
}

export async function reverifyOpportunity(req, res, next) {
  try {
    return res.json({ data: await reverifyFutureOpportunity({
      resourceId: req.validated.params.resourceId,
      userId: req.user.id,
      ...req.validated.body,
    }) });
  } catch (error) {
    if (error.code === 'FUTURE_OPPORTUNITY_NOT_FOUND') return res.status(404).json({ error: { code: error.code, message: error.message } });
    if (['FUTURE_OPPORTUNITY_EXPIRED', 'FUTURE_VALIDATION_ERROR'].includes(error.code)) {
      return res.status(400).json({ error: { code: error.code, message: error.message } });
    }
    return next(error);
  }
}

export async function listCourseMappings(req, res, next) {
  try { return res.json({ data: await listCoordinatorCourseMappings() }); }
  catch (error) { return next(error); }
}

export async function createCourseMapping(req, res, next) {
  try { return res.status(201).json({ data: await createCourseCompetencyMap({ ...req.validated.body, userId: req.user.id }) }); }
  catch (error) {
    if (error.code === 'COURSE_NOT_FOUND') return res.status(404).json({ error: { code: error.code, message: error.message } });
    if (error.code === 'FUTURE_COMPETENCY_NOT_FOUND') return res.status(400).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

export async function retireCourseMapping(req, res, next) {
  try { return res.json({ data: await retireCourseCompetencyMap({ mappingId: req.validated.params.mappingId }) }); }
  catch (error) {
    if (error.code === 'MAPPING_NOT_FOUND') return res.status(404).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

export async function createMilestoneMapping(req, res, next) {
  try { return res.status(201).json({ data: await createMilestoneCompetencyMap({ ...req.validated.body, userId: req.user.id }) }); }
  catch (error) {
    if (error.code === 'FUTURE_COMPETENCY_NOT_FOUND') return res.status(400).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

export async function retireMilestoneMapping(req, res, next) {
  try { return res.json({ data: await retireMilestoneCompetencyMap({ mappingId: req.validated.params.mappingId }) }); }
  catch (error) {
    if (error.code === 'MAPPING_NOT_FOUND') return res.status(404).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

export async function createCompetency(req, res, next) {
  try { return res.status(201).json({ data: await createFutureCompetency(req.validated.body) }); }
  catch (error) {
    if (error.code === 'FUTURE_COMPETENCY_EXISTS') return res.status(409).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

export async function updateCompetency(req, res, next) {
  try { return res.json({ data: await updateFutureCompetency({ key: req.validated.params.key, input: req.validated.body }) }); }
  catch (error) {
    if (error.code === 'FUTURE_COMPETENCY_NOT_FOUND') return res.status(404).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

export async function getEvidenceMap(req, res, next) {
  try { return res.json({ data: await getAcademicEvidenceMap(req.user.studentId) }); }
  catch (error) {
    if (error.code === 'STUDENT_NOT_FOUND') return res.status(404).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

export async function updateOpportunityTracking(req, res, next) {
  try { return res.json({ data: await updateStudentOpportunityTracker({ studentId: req.user.studentId, ...req.validated.body }) }); }
  catch (error) {
    if (error.code === 'FUTURE_OPPORTUNITY_NOT_FOUND') return res.status(404).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

export async function updatePathwaySharing(req, res, next) {
  try {
    return res.json({ data: await setPathwayAdvisorSharing({ studentId: req.user.studentId, pathwayId: req.validated.params.pathwayId, ...req.validated.body }) });
  } catch (error) {
    if (error.code === 'FUTURE_PATHWAY_NOT_FOUND') return res.status(404).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

export async function listAdvisorFutures(req, res, next) {
  try { return res.json({ data: await listAdvisorSharedFutures(req.user.id) }); }
  catch (error) { return next(error); }
}

export async function getFutureInsights(req, res, next) {
  try { return res.json({ data: await getPrivacySafeFutureInsights() }); }
  catch (error) { return next(error); }
}

export async function updateFuturePreferences(req, res, next) {
  try { return res.json({ data: await updateStudentFuturePreferences(req.user.studentId, req.validated.body) }); }
  catch (error) { return next(error); }
}

export async function updateFutureMug(req, res, next) {
  try { return res.json({ data: await updateStudentFutureMug(req.user.studentId, req.validated.body) }); }
  catch (error) { return next(error); }
}

export async function getAdvisorCourseRelevance(req, res, next) {
  try { return res.json({ data: await getAdvisorPathwayCourseRelevance({ advisorUserId: req.user.id, ...req.validated.query }) }); }
  catch (error) {
    if (['ADVISOR_STUDENT_NOT_FOUND', 'PATHWAY_NOT_SHARED', 'FUTURE_GUIDANCE_NOT_FOUND', 'TERM_NOT_FOUND'].includes(error.code)) {
      return res.status(404).json({ error: { code: error.code, message: error.message } });
    }
    return next(error);
  }
}

export async function getCoordinatorElectiveContext(req, res, next) {
  try { return res.json({ data: await listCoordinatorElectiveContext() }); }
  catch (error) { return next(error); }
}

export async function getCoordinatorCourseRelevance(req, res, next) {
  try { return res.json({ data: await getCoordinatorPathwayCourseRelevance(req.validated.query) }); }
  catch (error) {
    if (['STUDENT_NOT_FOUND', 'FUTURE_GUIDANCE_NOT_FOUND', 'TERM_NOT_FOUND'].includes(error.code)) {
      return res.status(404).json({ error: { code: error.code, message: error.message } });
    }
    return next(error);
  }
}

export async function getMyScadGuide(req, res, next) {
  try { return res.json({ data: await getStudentScadGuide(req.user.studentId) }); }
  catch (error) {
    if (error.code === 'STUDENT_NOT_FOUND') return res.status(404).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

export async function checkMyScadInternship(req, res, next) {
  try { return res.json({ data: await checkStudentScadInternship(req.user.studentId, req.validated.body) }); }
  catch (error) {
    if (error.code === 'STUDENT_NOT_FOUND') return res.status(404).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

export async function parseScadBooklet(req, res, next) {
  try { return res.json({ data: await parseAdminScadBooklet(req.validated.body) }); }
  catch (error) {
    if (error.code === 'SCAD_PDF_INVALID') return res.status(400).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

export async function importScadOpportunities(req, res, next) {
  try { return res.status(201).json({ data: await importAdminScadOpportunities({ ...req.validated.body, userId: req.user.id }) }); }
  catch (error) {
    if (error.code === 'FUTURE_PATHWAY_INVALID') return res.status(400).json({ error: { code: error.code, message: error.message } });
    return next(error);
  }
}

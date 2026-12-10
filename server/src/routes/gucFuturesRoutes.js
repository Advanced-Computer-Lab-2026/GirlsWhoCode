import { Router } from 'express';
import { requireFeatureActors, requireFeatureUser } from '../middleware/requireFeatureUser.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  createFuturePathwaySchema,
  updateFuturePathwaySchema,
  createFutureOpportunitySchema,
  updateFutureOpportunitySchema,
  deleteFutureOpportunitySchema,
  createPersonalEvidenceSchema,
  createCourseCompetencyMapSchema,
  createMilestoneCompetencyMapSchema,
  retireMappingSchema,
  createFutureCompetencySchema,
  updateFutureCompetencySchema,
  listFuturePathwaysSchema,
  advisorCourseRelevanceSchema,
  saveFuturePathwaySchema,
  simulateFuturePathwaysSchema,
  updatePersonalEvidenceSchema,
  updateFutureStatusSchema,
  reverifyFutureOpportunitySchema,
  updateOpportunityTrackerSchema,
  updatePathwaySharingSchema,
  updateFuturePreferencesSchema,
  updateFutureMugSchema,
  checkScadInternshipSchema,
  parseScadBookletSchema,
  importScadOpportunitiesSchema,
} from '../validation/gucFuturesSchemas.js';
import {
  createPathway,
  updatePathway,
  createOpportunity,
  updateOpportunity,
  removeOpportunity,
  createEvidence,
  createCourseMapping,
  retireCourseMapping,
  createMilestoneMapping,
  retireMilestoneMapping,
  createCompetency,
  updateCompetency,
  getMyFutureProfile,
  listPathways,
  listOpportunities,
  getPathwayGuidance,
  simulatePathways,
  getPostgraduateRoutes,
  listEvidence,
  listCourseMappings,
  getEvidenceMap,
  savePathway,
  updateEvidence,
  getCatalog,
  updateResourceStatus,
  reverifyOpportunity,
  updateOpportunityTracking,
  updatePathwaySharing,
  listAdvisorFutures,
  getAdvisorCourseRelevance,
  getCoordinatorElectiveContext,
  getCoordinatorCourseRelevance,
  getFutureInsights,
  updateFuturePreferences,
  updateFutureMug,
  getMyScadGuide,
  checkMyScadInternship,
  parseScadBooklet,
  importScadOpportunities,
} from '../controllers/gucFuturesController.js';

const router = Router();

router.use(requireFeatureUser);
router.get('/pathways', validateRequest(listFuturePathwaysSchema), listPathways);
router.get('/me', requireFeatureActors('normal_student', 'advising_student'), getMyFutureProfile);
router.patch('/me/mug', requireFeatureActors('normal_student', 'advising_student'), validateRequest(updateFutureMugSchema), updateFutureMug);
router.put('/me/pathways', requireFeatureActors('normal_student', 'advising_student'), validateRequest(saveFuturePathwaySchema), savePathway);
router.get('/me/pathway-guidance', requireFeatureActors('normal_student', 'advising_student'), validateRequest(listFuturePathwaysSchema), getPathwayGuidance);
router.post('/me/simulate', requireFeatureActors('normal_student', 'advising_student'), validateRequest(simulateFuturePathwaysSchema), simulatePathways);
router.get('/me/postgraduate-routes', requireFeatureActors('normal_student', 'advising_student'), validateRequest(listFuturePathwaysSchema), getPostgraduateRoutes);
router.get('/me/scad-guide', requireFeatureActors('normal_student', 'advising_student'), validateRequest(listFuturePathwaysSchema), getMyScadGuide);
router.post('/me/scad-check', requireFeatureActors('normal_student', 'advising_student'), validateRequest(checkScadInternshipSchema), checkMyScadInternship);
router.get('/opportunities', requireFeatureActors('normal_student', 'advising_student'), validateRequest(listFuturePathwaysSchema), listOpportunities);
router.get('/me/evidence', requireFeatureActors('normal_student', 'advising_student'), validateRequest(listFuturePathwaysSchema), listEvidence);
router.get('/me/evidence-map', requireFeatureActors('normal_student', 'advising_student'), validateRequest(listFuturePathwaysSchema), getEvidenceMap);
router.put('/me/opportunity-tracking', requireFeatureActors('normal_student', 'advising_student'), validateRequest(updateOpportunityTrackerSchema), updateOpportunityTracking);
router.patch('/me/pathways/:pathwayId/sharing', requireFeatureActors('advising_student'), validateRequest(updatePathwaySharingSchema), updatePathwaySharing);
router.put('/me/preferences', requireFeatureActors('normal_student', 'advising_student'), validateRequest(updateFuturePreferencesSchema), updateFuturePreferences);
router.post('/me/evidence', requireFeatureActors('normal_student', 'advising_student'), validateRequest(createPersonalEvidenceSchema), createEvidence);
router.patch('/me/evidence/:evidenceId', requireFeatureActors('normal_student', 'advising_student'), validateRequest(updatePersonalEvidenceSchema), updateEvidence);

router.get('/coordinator/course-mappings', requireFeatureActors('coordinator'), validateRequest(listFuturePathwaysSchema), listCourseMappings);
router.post('/coordinator/course-mappings', requireFeatureActors('coordinator'), validateRequest(createCourseCompetencyMapSchema), createCourseMapping);
router.patch('/coordinator/course-mappings/:mappingId/retire', requireFeatureActors('coordinator'), validateRequest(retireMappingSchema), retireCourseMapping);
router.post('/coordinator/milestone-mappings', requireFeatureActors('coordinator'), validateRequest(createMilestoneCompetencyMapSchema), createMilestoneMapping);
router.patch('/coordinator/milestone-mappings/:mappingId/retire', requireFeatureActors('coordinator'), validateRequest(retireMappingSchema), retireMilestoneMapping);
router.get('/coordinator/elective-guidance-context', requireFeatureActors('coordinator'), validateRequest(listFuturePathwaysSchema), getCoordinatorElectiveContext);
router.get('/coordinator/course-relevance', requireFeatureActors('coordinator'), validateRequest(advisorCourseRelevanceSchema), getCoordinatorCourseRelevance);

router.get('/advisor/shared-futures', requireFeatureActors('advisor'), validateRequest(listFuturePathwaysSchema), listAdvisorFutures);
router.get('/advisor/course-relevance', requireFeatureActors('advisor'), validateRequest(advisorCourseRelevanceSchema), getAdvisorCourseRelevance);

router.get('/admin/catalog', requireFeatureActors('administrator'), validateRequest(listFuturePathwaysSchema), getCatalog);
router.get('/admin/insights', requireFeatureActors('administrator'), validateRequest(listFuturePathwaysSchema), getFutureInsights);
router.post('/admin/competencies', requireFeatureActors('administrator'), validateRequest(createFutureCompetencySchema), createCompetency);
router.patch('/admin/competencies/:key', requireFeatureActors('administrator'), validateRequest(updateFutureCompetencySchema), updateCompetency);
router.post('/pathways', requireFeatureActors('administrator'), validateRequest(createFuturePathwaySchema), createPathway);
router.patch('/admin/pathways/:resourceId', requireFeatureActors('administrator'), validateRequest(updateFuturePathwaySchema), updatePathway);
router.post('/opportunities', requireFeatureActors('administrator'), validateRequest(createFutureOpportunitySchema), createOpportunity);
router.patch('/admin/opportunities/:resourceId', requireFeatureActors('administrator'), validateRequest(updateFutureOpportunitySchema), updateOpportunity);
router.delete('/admin/opportunities/:resourceId', requireFeatureActors('administrator'), validateRequest(deleteFutureOpportunitySchema), removeOpportunity);

const resourceStatusRoute = (futureKind) => [
  requireFeatureActors('administrator'),
  validateRequest(updateFutureStatusSchema),
  (req, _res, next) => { req.futureKind = futureKind; next(); },
  updateResourceStatus,
];
router.patch('/admin/pathways/:resourceId/status', ...resourceStatusRoute('pathway'));
router.patch('/admin/opportunities/:resourceId/status', ...resourceStatusRoute('opportunity'));
router.patch('/admin/opportunities/:resourceId/reverify', requireFeatureActors('administrator'), validateRequest(reverifyFutureOpportunitySchema), reverifyOpportunity);
router.post('/admin/scad-booklet/parse', requireFeatureActors('administrator'), validateRequest(parseScadBookletSchema), parseScadBooklet);
router.post('/admin/scad-booklet/import', requireFeatureActors('administrator'), validateRequest(importScadOpportunitiesSchema), importScadOpportunities);

export default router;

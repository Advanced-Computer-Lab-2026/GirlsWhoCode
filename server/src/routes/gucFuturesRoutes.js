import { Router } from 'express';
import { requireFeatureActors, requireFeatureUser } from '../middleware/requireFeatureUser.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  createFuturePathwaySchema,
  createFutureOpportunitySchema,
  createPersonalEvidenceSchema,
  createCourseCompetencyMapSchema,
  createFutureCompetencySchema,
  updateFutureCompetencySchema,
  listFuturePathwaysSchema,
  advisorCourseRelevanceSchema,
  saveFuturePathwaySchema,
  updatePersonalEvidenceSchema,
  updateFutureStatusSchema,
  reverifyFutureOpportunitySchema,
  updateOpportunityTrackerSchema,
  updatePathwaySharingSchema,
  updateFuturePreferencesSchema,
} from '../validation/gucFuturesSchemas.js';
import {
  createPathway,
  createOpportunity,
  createEvidence,
  createCourseMapping,
  createCompetency,
  updateCompetency,
  getMyFutureProfile,
  listPathways,
  listOpportunities,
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
  getFutureInsights,
  updateFuturePreferences,
} from '../controllers/gucFuturesController.js';

const router = Router();

router.use(requireFeatureUser);
router.get('/pathways', validateRequest(listFuturePathwaysSchema), listPathways);
router.get('/me', requireFeatureActors('normal_student', 'advising_student'), getMyFutureProfile);
router.put('/me/pathways', requireFeatureActors('normal_student', 'advising_student'), validateRequest(saveFuturePathwaySchema), savePathway);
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
router.get('/advisor/shared-futures', requireFeatureActors('advisor'), validateRequest(listFuturePathwaysSchema), listAdvisorFutures);
router.get('/advisor/course-relevance', requireFeatureActors('advisor'), validateRequest(advisorCourseRelevanceSchema), getAdvisorCourseRelevance);
router.get('/admin/catalog', requireFeatureActors('administrator'), validateRequest(listFuturePathwaysSchema), getCatalog);
router.get('/admin/insights', requireFeatureActors('administrator'), validateRequest(listFuturePathwaysSchema), getFutureInsights);
router.post('/admin/competencies', requireFeatureActors('administrator'), validateRequest(createFutureCompetencySchema), createCompetency);
router.patch('/admin/competencies/:key', requireFeatureActors('administrator'), validateRequest(updateFutureCompetencySchema), updateCompetency);
router.post('/pathways', requireFeatureActors('administrator'), validateRequest(createFuturePathwaySchema), createPathway);
router.post('/opportunities', requireFeatureActors('administrator'), validateRequest(createFutureOpportunitySchema), createOpportunity);
const resourceStatusRoute = (futureKind) => [
  requireFeatureActors('administrator'),
  validateRequest(updateFutureStatusSchema),
  (req, _res, next) => { req.futureKind = futureKind; next(); },
  updateResourceStatus,
];
router.patch('/admin/pathways/:resourceId/status', ...resourceStatusRoute('pathway'));
router.patch('/admin/opportunities/:resourceId/status', ...resourceStatusRoute('opportunity'));
router.patch('/admin/opportunities/:resourceId/reverify', requireFeatureActors('administrator'), validateRequest(reverifyFutureOpportunitySchema), reverifyOpportunity);

export default router;

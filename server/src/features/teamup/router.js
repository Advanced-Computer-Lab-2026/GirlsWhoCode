import { Router } from 'express';
import { requireFeatureActors, requireFeatureUser } from '../../middleware/requireFeatureUser.js';
import { workItemAssigneeSchema, workItemStatusSchema, workItemSchema, applicationDecisionSchema, applicationSchema, invitationDecisionSchema, invitationSchema, date, id, listSchema, meetingSchema, profileSchema, projectSchema } from './validation.js';
import * as service from './service.js';

const router = Router();
const parameter = (req, name) => id.parse(req.params[name]);
const route = (handler, status = 200) => async (req, res, next) => {
    try {
        const studentId = req.user.studentId;
        await service.assertActiveStudent(studentId);
        res.status(status).json({ data: await handler(req, studentId) });
    } catch (error) {
        if (error.name === 'ZodError') {
            res.status(400).json({ error: { code: 'TEAMUP_INVALID', message: 'Check the fields and try again.',
                errors: error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message })) } });
        } else if (error.status && error.code?.startsWith('TEAMUP_')) {
            res.status(error.status).json({ error: { code: error.code, message: error.message } });
        } else {
            // Unexpected storage errors can contain query values and private inputs.
            next(new Error('TeamUp could not complete the operation.'));
        }
    }
};

router.use(requireFeatureUser, requireFeatureActors('normal_student', 'advising_student'));
router.get('/profile/me', route((req, studentId) => service.readProfile(studentId)));
router.put('/profile/me', route((req, studentId) => service.saveProfile(studentId, profileSchema.parse(req.body))));
router.get('/terms', route(() => service.readTerms()));
router.get('/academic-options', route(() => service.academicOptions()));
router.get('/projects', route((req, studentId) => service.listProjects(studentId, listSchema.parse(req.query))));
router.get('/projects/summary', route((req, studentId) => service.ownedProjectSummary(studentId)));
router.post('/projects', route((req, studentId) => service.saveProject(studentId, projectSchema.parse(req.body)), 201));
router.get('/projects/:projectId', route((req, studentId) => service.projectDetails(studentId, parameter(req, 'projectId'))));
router.get('/projects/:projectId/applications', route((req, studentId) =>
    service.listProjectApplications(studentId, parameter(req, 'projectId'))));
router.post('/projects/:projectId/applications/:applicationId/decision', route((req, studentId) =>
    service.decideApplication(studentId, parameter(req, 'projectId'), parameter(req, 'applicationId'), applicationDecisionSchema.parse(req.body).decision)));
router.post('/projects/:projectId/applications', route((req, studentId) =>
    service.applyForProject(studentId, parameter(req, 'projectId'), applicationSchema.parse(req.body)), 201));
router.get('/projects/:projectId/invitations', route((req, studentId) =>
    service.listProjectInvitations(studentId, parameter(req, 'projectId'))));
router.post('/projects/:projectId/invitations', route((req, studentId) =>
    service.inviteStudent(studentId, parameter(req, 'projectId'), invitationSchema.parse(req.body)), 201));
router.patch('/projects/:projectId', route((req, studentId) =>
    service.saveProject(studentId, projectSchema.parse(req.body), parameter(req, 'projectId'))));
router.post('/projects/:projectId/close', route((req, studentId) => service.closeProject(studentId, parameter(req, 'projectId'))));
router.get('/projects/:projectId/recommendations/teammates', route((req, studentId) =>
    service.recommendTeammates(studentId, parameter(req, 'projectId'), id.parse(req.query.roleId))));
router.get('/recommendations/projects', route((req, studentId) => service.recommendProjects(studentId)));
router.get('/applications/me', route((req, studentId) => service.listMyApplications(studentId)));
router.post('/applications/:applicationId/withdraw', route((req, studentId) =>
    service.withdrawApplication(studentId, parameter(req, 'applicationId'))));
router.get('/invitations/me', route((req, studentId) => service.listMyInvitations(studentId)));
router.post('/invitations/:invitationId/decision', route((req, studentId) =>
    service.decideInvitation(studentId, parameter(req, 'invitationId'), invitationDecisionSchema.parse(req.body).decision)));
router.get('/teams', route((req, studentId) => service.listMyTeams(studentId)));
router.get('/teams/:teamId/work-items', route((req, studentId) => service.listWorkItems(studentId, parameter(req, 'teamId'))));
router.post('/teams/:teamId/work-items', route((req, studentId) => service.createWorkItem(studentId, parameter(req, 'teamId'), workItemSchema.parse(req.body)), 201));
router.patch('/teams/:teamId/work-items/:itemId/assignee', route((req, studentId) =>
    service.reassignWorkItem(studentId, parameter(req, 'teamId'), parameter(req, 'itemId'), workItemAssigneeSchema.parse(req.body).assigneeMembershipId)));
router.patch('/teams/:teamId/work-items/:itemId/status', route((req, studentId) =>
    service.updateWorkItemStatus(studentId, parameter(req, 'teamId'), parameter(req, 'itemId'), workItemStatusSchema.parse(req.body).status)));
router.get('/teams/:teamId/members', route((req, studentId) => service.listTeamMembers(studentId, parameter(req, 'teamId'))));
router.post('/teams/:teamId/members/:membershipId/end', route((req, studentId) => service.endMembership(studentId, parameter(req, 'teamId'), parameter(req, 'membershipId'))));
router.get('/teams/:teamId/availability', route((req, studentId) =>
    service.teamAvailability(studentId, parameter(req, 'teamId'), date.optional().parse(req.query.from), id.optional().parse(req.query.meetingId))));
router.get('/teams/:teamId/meetings', route((req, studentId) => service.listMeetings(studentId, parameter(req, 'teamId'))));
router.post('/teams/:teamId/meetings', route((req, studentId) =>
    service.writeMeeting(studentId, parameter(req, 'teamId'), null, meetingSchema.parse(req.body)), 201));
router.patch('/teams/:teamId/meetings/:meetingId', route((req, studentId) =>
    service.writeMeeting(studentId, parameter(req, 'teamId'), parameter(req, 'meetingId'), meetingSchema.parse(req.body))));
router.post('/teams/:teamId/meetings/:meetingId/cancel', route((req, studentId) =>
    service.writeMeeting(studentId, parameter(req, 'teamId'), parameter(req, 'meetingId'), null)));

export default router;

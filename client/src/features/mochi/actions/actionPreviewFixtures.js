import { actionTypes } from './actionPreviewData.js';

// Prompt triggers are exact, explicitly fictional, and used only in development.
const fixtures = [
    {
        prompt: 'preview submit slot change',
        type: 'SUBMIT_SLOT_CHANGE_REQUEST',
        title: 'Submit a slot-change request',
        summary: 'Send a fictional request for review. This does not move the class.',
        details: [['Course', 'Storybook Computing'], ['Current group', 'Tutorial A'], ['Preference', 'Morning group']],
    },
    {
        prompt: 'preview withdraw slot change',
        type: 'WITHDRAW_SLOT_CHANGE_REQUEST',
        title: 'Withdraw a slot-change request',
        summary: 'Withdraw the fictional request. Cancelling this proposal leaves the request in place.',
        details: [['Course', 'Paper Lantern Design'], ['Example request', 'DEMO-204'], ['Request status', 'Pending review']],
    },
    {
        prompt: 'preview create academic term',
        type: 'CREATE_ACADEMIC_TERM',
        title: 'Create an academic term',
        summary: 'Create a fictional academic term with these dates.',
        details: [
            ['Academic year', '2030/2031'], ['Season', 'WINTER'],
            ['Registration', '2030-08-15 to 2030-09-05'], ['Term', '2030-09-06 to 2031-01-31'],
            ['Teaching', '2030-09-08 to 2030-12-20'], ['Advising deadline', '2030-09-18'],
            ['Whole-schedule swap deadline', '2030-09-20'],
        ],
    },
    {
        prompt: 'preview change course publication',
        type: 'CHANGE_COURSE_PUBLICATION',
        title: 'Change course publication',
        summary: 'Publish a fictional course offering.',
        details: [['Offering', 'DEMO 204 — Storybook Computing'], ['Current visibility', 'Unpublished'], ['New visibility', 'Published']],
    },
];

const scenarios = new Set(['success', 'fail', 'conflict', 'uncertain', 'expires']);

export function actionFixtureForPrompt(prompt, role, { id, now }) {
    const [command, scenario = 'success', extra] = prompt.trim().toLowerCase().split(/\s*\/\s*/);
    const fixture = fixtures.find(item => item.prompt === command && actionTypes[item.type].role === role);
    if (!fixture || extra !== undefined || !scenarios.has(scenario)) return null;

    return {
        scenario,
        action: {
            id,
            type: fixture.type,
            title: fixture.title,
            summary: fixture.summary,
            details: fixture.details.map(([label, value]) => ({ label, value })),
            status: 'PENDING',
            expiresAt: new Date(now + (scenario === 'expires' ? 8000 : 600_000)).toISOString(),
        },
    };
}

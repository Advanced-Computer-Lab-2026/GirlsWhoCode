// Synthetic examples for development only. Do not import from the production transport.
export const previewPrompts = [
    'Show me my schedule.',
    'What courses am I registered in?',
    'Show me my requests.',
    'Show me my statistics.',
];

const fixtures = [
    {
        match: /\b(schedule|timetable)\b/i,
        card: {
            type: 'schedule',
            title: 'Example weekly schedule',
            data: {
                sessions: [
                    { day: 'Monday', start: '09:00', end: '10:30', course: 'Paper Lantern Design', location: 'Studio A' },
                    { day: 'Wednesday', start: '13:00', end: '14:30', course: 'Storybook Computing', location: 'Workshop B' },
                ],
            },
        },
    },
    {
        match: /\b(courses?|registered)\b/i,
        card: {
            type: 'course',
            title: 'Example registered courses',
            data: {
                courses: [
                    { code: 'DEMO 101', name: 'Paper Lantern Design', credits: 3 },
                    { code: 'DEMO 204', name: 'Storybook Computing', credits: 2 },
                ],
            },
        },
    },
    {
        match: /\b(requests?)\b/i,
        card: {
            type: 'request',
            title: 'Example requests',
            data: {
                requests: [
                    { label: 'Switch illustration workshop group', submitted: '2026-12-03', status: 'Pending' },
                    { label: 'Move to the morning studio session', submitted: '2026-12-01', status: 'Approved' },
                ],
            },
        },
    },
    {
        match: /\b(statistics|stats)\b/i,
        card: {
            type: 'statistics',
            title: 'Example activity statistics',
            data: {
                metrics: [
                    { label: 'Registered courses', value: 2 },
                    { label: 'Planned sessions', value: 4 },
                    { label: 'Missed sessions', value: 0 },
                ],
            },
        },
    },
];

export function cardsForPreviewPrompt(prompt) {
    return fixtures.filter(({ match }) => match.test(prompt)).map(({ card }) => structuredClone(card));
}

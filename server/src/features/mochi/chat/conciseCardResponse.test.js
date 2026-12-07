import test from 'node:test';
import assert from 'node:assert/strict';
import { conciseCardResponse } from './conciseCardResponse.js';
const schedule = { type: 'schedule', data: { sessions: [{}, {}] } };
const course = { type: 'course', data: { courses: [{ credits: 5 }, { credits: 6 }] } };
test('simple schedule request uses a concise card introduction', () => {
    assert.equal(conciseCardResponse('Show me my weekly schedule.', [schedule], 'Long schedule'), 'Here is your schedule with 2 scheduled sessions.');
});
test('registered courses summary calculates credits from the validated card', () => {
    for (const message of ['What courses am I currently registered in?', 'Show my registered courses and total credit hours.']) {
        assert.equal(conciseCardResponse(message, [course], 'Long table'), 'You have 2 registered courses, totaling 11 credit hours.');
    }
});
test('preserves answers to analytical requests, other terms, and missing or multiple cards', () => {
    for (const [message, cards] of [['Show me my weekly schedule and free days.', [schedule]], ['Show my schedule for summer.', [schedule]], ['Show my schedule.', []], ['Show my schedule.', [schedule, course]], ['Show my schedule.', [course]]]) {
        assert.equal(conciseCardResponse(message, cards, 'Original'), 'Original');
    }
});

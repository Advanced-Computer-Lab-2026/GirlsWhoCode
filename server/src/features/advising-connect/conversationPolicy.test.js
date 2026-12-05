import {test} from 'node:test';
import assert from 'node:assert/strict';
import {conversationSummary} from './conversationPolicy.js';
const c={_id:'c',studentId:'s',advisorId:'a',advisorPinned:true,advisorUnread:3,studentUnread:2,lastSender:'student',secret:'hidden'};
test('advisor summary',()=>{const x=conversationSummary(c,{actor:'advisor'});assert.equal(x.unreadCount,3);assert.equal(x.awaitingResponse,true);assert.equal(x.pinned,true);assert.equal(x.secret,undefined);});
test('student summary hides advisor state',()=>{const x=conversationSummary(c,{actor:'advising_student'});assert.equal(x.unreadCount,2);assert.equal(x.pinned,false);assert.equal(x.awaitingResponse,false);});

import test from 'node:test';
import assert from 'node:assert/strict';
import { authenticate, validateLogin, loginFeedback, ROLE_DESTINATIONS } from '../src/lib/loginFlow.js';
const failure = (status, code, details) => ({ response: { status, data: { error: { code, details } } } });
test('empty and malformed fields', () => {
    assert.deepEqual(Object.keys(validateLogin('', '')), ['email','password']);
    assert.ok(validateLogin('abc', 'x').email);
    assert.deepEqual(validateLogin('  student@example.com ', ' '), {});
});
for (const [status, code, kind] of [[401,'INVALID_CREDENTIALS','credentials'],[401,'INVALID_DOMAIN','credentials'],[403,'ACCOUNT_INACTIVE','credentials'],[403,'CSRF_INVALID','service'],[403,'FORBIDDEN','access'],[429,'RATE_LIMIT','rate'],[500,'INTERNAL_SERVER_ERROR','service'],[404,'NOT_FOUND','service']]) {
    test(`${status} ${code} maps to ${kind}`, () => assert.equal(loginFeedback(failure(status,code),'login').kind,kind));
}
test('backend validation details map to field feedback', () => assert.deepEqual(loginFeedback(failure(400,'VALIDATION_ERROR',[{field:'body.email'},{field:'body.password'}]),'login').fields,{email:'Enter a valid email address.',password:'Enter your password.'}));
test('network and timeout are distinct', () => { assert.match(loginFeedback({},'login').message,/connect/); assert.match(loginFeedback({code:'ECONNABORTED'},'login').message,/timed out/); });
test('wrong password never enters session verification', async () => {
    const result = await authenticate({post: async()=>{throw failure(401,'INVALID_CREDENTIALS')},get:async()=>assert.fail('session called')},'x@y.com','wrong');
    assert.equal(result.feedback.kind,'credentials');
});
for (const [role,destination] of Object.entries(ROLE_DESTINATIONS)) test(`verified ${role} routes correctly`,async()=>{
    const user={role}; const calls=[];
    const result=await authenticate({post:async(path,body)=>{calls.push(path);assert.deepEqual(body,{email:'x@y.com',password:' pass '});return {data:{data:{role}}}},get:async path=>{calls.push(path);return {data:{data:{user}}}}},' X@Y.COM ',' pass ');
    assert.deepEqual(calls,['/auth/login','/auth/me']);assert.deepEqual(result,{user,destination});
});
test('session failure is not a credential error', async()=>{
    const result=await authenticate({post:async()=>({data:{data:{role:'ADVISOR'}}}),get:async()=>{throw failure(401,'UNAUTHORIZED')}},'x@y.com','x');assert.equal(result.feedback.kind,'session');
});
test('mismatched session cannot navigate',async()=>{const result=await authenticate({post:async()=>({data:{data:{role:'ADVISOR'}}}),get:async()=>({data:{data:{user:{role:'ADMINISTRATOR'}}}})},'x@y.com','x');assert.equal(result.feedback.kind,'session');});
test('unknown role cannot navigate',async()=>{const result=await authenticate({post:async()=>({data:{data:{role:'constructor'}}}),get:async()=>({data:{data:{user:{role:'constructor'}}}})},'x@y.com','x');assert.equal(result.feedback.kind,'access');});

test('null rejection is safely handled', async () => {
    const res = await authenticate({post: async()=>{throw null}}, 'a@b.com','x');
    assert.equal(res.feedback.kind,'service');
});
test('malformed role fails without verifying session', async () => {
    const res = await authenticate({post: async()=>({data:{data:{role:42}}}),get:()=>assert.fail('unexpected session request')}, 'a@b.com','x');
    assert.equal(res.feedback.kind,'service');
});
test('credentials remain generic even for inactive account', () => {
    assert.deepEqual(loginFeedback(failure(403,'ACCOUNT_INACTIVE'),'login'), loginFeedback(failure(401,'INVALID_CREDENTIALS'),'login'));
});

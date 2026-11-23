import test from 'node:test';
import assert from 'node:assert/strict';
import { req91SharedStripeConfig } from '../src/services/req91SharedStripeRuntime.js';
const env={NODE_ENV:'development',REQ91_SHARED_STRIPE:'enabled',REQ91_SHARED_PROJECT:'acl-fictional-project',REQ91_SHARED_EXPECTED_HOST:'example.mongodb.net',REQ91_SHARED_EXPECTED_DATABASE:'evaluation',MONGO_URI:'mongodb+srv://example.mongodb.net/evaluation',REQ91_SHARED_REQUEST_IDS:JSON.stringify(['1'.repeat(24)]),REQ91_STRIPE_MODE:'test',STRIPE_SECRET_KEY:'rk_test_FICTIONAL',STRIPE_WEBHOOK_SECRET:'whsec_FICTIONAL',STRIPE_ACCOUNT_ID:'acct_FICTIONAL',STRIPE_RETURN_ORIGIN:'http://localhost:5173'};
test('shared Stripe defaults disabled; explicitly enabled sandbox coexists with shared Pay Later',()=>{
 assert.equal(req91SharedStripeConfig({}),null);assert.equal(req91SharedStripeConfig({REQ91_SHARED_STRIPE:'disabled'}),null);
 const config=req91SharedStripeConfig({...env,REQ92_SHARED_PAY_LATER:'enabled'});
 assert.equal(config.database,'evaluation');assert.deepEqual(config.requestIds,['1'.repeat(24)]);
});
for(const [name,change] of Object.entries({invalidFlag:{REQ91_SHARED_STRIPE:'true'},wrongProject:{REQ91_SHARED_PROJECT:'other'},wrongHost:{REQ91_SHARED_EXPECTED_HOST:'other.mongodb.net'},wrongDatabase:{REQ91_SHARED_EXPECTED_DATABASE:'other'},localPayNow:{REQ91_LOCAL_PAY_NOW:'enabled'},localPayLater:{REQ92_LOCAL_PAY_LATER:'enabled'},emptyScope:{REQ91_SHARED_REQUEST_IDS:'[]'},duplicateScope:{REQ91_SHARED_REQUEST_IDS:JSON.stringify(['1'.repeat(24),'1'.repeat(24)])},liveKey:{STRIPE_SECRET_KEY:'sk_live_FORBIDDEN'},missingStripe:{REQ91_STRIPE_MODE:''},production:{NODE_ENV:'production'},insecure:{MONGO_URI:env.MONGO_URI+'?tlsAllowInvalidCertificates=true'}}))test(`shared Stripe refuses ${name}`,()=>assert.throws(()=>req91SharedStripeConfig({...env,...change})));

test('sandbox activation does not require a separate approval-reference string',()=>{
  const config=req91SharedStripeConfig({...env,REQ91_SHARED_APPROVAL_REFERENCE:undefined,REQ92_SHARED_APPROVAL_REFERENCE:'REQ92-ONLY'});
  assert.equal(config.scope,'requests');
  assert.equal(config.approvalReference,undefined);
});
test('all-eligible sandbox scope still requires explicit fictional project and correct database',()=>{
  const {REQ91_SHARED_REQUEST_IDS,...withoutAllowlist}=env;
  const config=req91SharedStripeConfig({...withoutAllowlist,REQ91_SHARED_STRIPE_SCOPE:'all-eligible'});
  assert.equal(config.scope,'all-eligible');
  assert.deepEqual(config.requestIds,[]);
  assert.throws(()=>req91SharedStripeConfig({...withoutAllowlist,REQ91_SHARED_STRIPE_SCOPE:'all-eligible',REQ91_SHARED_PROJECT:'other'}));
  assert.throws(()=>req91SharedStripeConfig({...withoutAllowlist,REQ91_SHARED_STRIPE_SCOPE:'all-eligible',REQ91_SHARED_EXPECTED_DATABASE:'other'}));
});

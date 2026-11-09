// Test-only entry point injecting a fictional provider into the NORMAL app.
import { app, startServer } from '../../src/index.js';
import { ExtraHoursGatewayAttempt } from '../../src/models/ExtraHoursGatewayAttempt.js';
import { req91ProviderFixture } from '../fixtures/req91ProviderFixture.js';
if (process.env.NODE_ENV !== 'test' || process.env.REQ92_RUN_DISPOSABLE_TESTS !== 'yes') throw new Error('Owned disposable test runner required.');
const origin = `http://127.0.0.1:${process.env.PORT}`;
const fixture = req91ProviderFixture(origin);
app.get('/test-provider/checkout/:id', async (req, res) => {
  const attempt = await ExtraHoursGatewayAttempt.findById(req.params.id).lean();
  if (!attempt) return res.sendStatus(404);
  let returnOrigin;
  try { const url = new URL(req.query.returnOrigin); if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || url.username || url.password) return res.sendStatus(400); returnOrigin = url.origin; }
  catch { return res.sendStatus(400); }
  res.set('Content-Security-Policy', "default-src 'self'; script-src 'unsafe-inline'; connect-src 'self'");
  res.send(`<!doctype html><h1>Fictional sandbox checkout</h1><button id="complete">Complete fictional sandbox payment</button><script>
  document.querySelector('#complete').onclick=async()=>{const t=await (await fetch('/api/auth/csrf-token')).json();
  const r=await fetch('/test-provider/complete/${attempt._id}',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':t.data.csrfToken},body:'{}'});
  if(r.ok)location.href='${returnOrigin}/student/extra-hours/${attempt.requestId}/pay-now';};</script>`);
});
app.post('/test-provider/complete/:id', async (req, res) => {
  const attempt = await ExtraHoursGatewayAttempt.findById(req.params.id).lean();
  if (!attempt) return res.sendStatus(404);
  const callback = fixture.callback(attempt);
  const result = await fetch(`${origin}/api/extra-hours-payments/paymob/webhook?hmac=${callback.hmac}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(callback.body) });
  res.sendStatus(result.status);
});
await startServer({ paymentProvider: fixture.provider });

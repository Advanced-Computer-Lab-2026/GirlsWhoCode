// Test-only entry point injecting a fictional provider into the NORMAL app.
import { createExtraHoursHostedPaymentService } from '../../src/services/extraHoursHostedPaymentService.js';
import { req91LocalConfig } from '../../src/services/req91PaymentRuntime.js';
import { requireFeatureUser, requireFeatureActors } from '../../src/middleware/requireFeatureUser.js';
import { requireCsrfToken } from '../../src/middleware/csrfProtection.js';
import { ExtraHoursGatewayAttempt } from '../../src/models/ExtraHoursGatewayAttempt.js';
import { req91ProviderFixture } from '../fixtures/req91ProviderFixture.js';
if (process.env.NODE_ENV !== 'test' || process.env.REQ92_RUN_DISPOSABLE_TESTS !== 'yes' || !req91LocalConfig()) throw new Error('Explicit isolated test environment required.');
const { app, startServer } = await import('../../src/index.js');
const origin = `http://127.0.0.1:${process.env.PORT}`;
const returnOrigin = process.env.REQ91_MOCK_RETURN_ORIGIN || null;
if (returnOrigin && !/^http:\/\/(localhost|127\.0\.0\.1):5173$/.test(returnOrigin)) throw new Error('Loopback website origin required.');
const fixture = req91ProviderFixture(returnOrigin || origin);
const outcomes = ['SUCCEEDED', 'FAILED', 'PENDING', 'CANCELLED'];
const completing = new Set();
const auth = [requireFeatureUser, requireFeatureActors('advising_student')];
async function owned(req, res) {
  if (!/^[a-f\d]{24}$/.test(req.params.id)) { res.sendStatus(400); return null; }
  const attempt = await ExtraHoursGatewayAttempt.findOne({ _id: req.params.id, studentId: req.user.studentId }).lean();
  if (!attempt) { res.sendStatus(404); return null; } return attempt;
}
app.get('/test-provider/checkout/:id', ...auth, async (req, res) => {
  const attempt = await owned(req, res); if (!attempt) return;
  let destination = returnOrigin;
  if (!destination) {
    try { const url = new URL(req.query.returnOrigin); if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(url.hostname)
      || url.username || url.password || url.search || url.hash || url.pathname !== '/') return res.sendStatus(400); destination = url.origin; }
    catch { return res.sendStatus(400); }
  }
  res.set('Cache-Control', 'no-store');
  res.set('Content-Security-Policy', "default-src 'self'; script-src 'unsafe-inline'; connect-src 'self'");
  res.send(`<!doctype html><title>Fictional payment provider</title><h1>Fictional sandbox checkout</h1>
  <p>LOCAL MOCK ONLY. No Paymob connection, card input or real payment.</p><p>Amount: ${attempt.amountPiasters / 100} ${attempt.currency}</p>
  ${outcomes.map(status => `<button id="${status === 'SUCCEEDED' ? 'complete' : status.toLowerCase()}" data-outcome="${status}">${status === 'SUCCEEDED' ? 'Complete fictional sandbox payment' : `Simulate ${status.toLowerCase()} payment`}</button>`).join('')}
  <p id="result" role="status"></p><script>
  let busy=false;document.querySelectorAll('button').forEach(button=>button.onclick=async()=>{if(busy)return;busy=true;
  try{const t=await(await fetch('/api/auth/csrf-token')).json();const r=await fetch('/test-provider/complete/${attempt._id}',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':t.data.csrfToken},body:JSON.stringify({outcome:button.dataset.outcome})});
  if(r.ok||r.status===409)location.href=${JSON.stringify(`${destination}/student/extra-hours/${attempt.requestId}/pay-now`)};
  else document.querySelector('#result').textContent='Mock provider refused the request. Return to payment details and refresh.';
  }catch{document.querySelector('#result').textContent='Outcome uncertain. Refresh payment details before further action.';}finally{busy=false;}});
  </script>`);
});
app.post('/test-provider/complete/:id', ...auth, requireCsrfToken, async (req, res) => {
  const attempt = await owned(req, res); if (!attempt) return;
  const keys = Object.keys(req.body || {}), outcome = req.body?.outcome || 'SUCCEEDED';
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)
      || keys.some(key => key !== 'outcome') || !outcomes.includes(outcome)) return res.sendStatus(400);
  const prior = fixture.transactions.get(attempt.transactionReference);
  if (attempt.reconciliationRequired || attempt.expiresAt <= new Date() || attempt.status === 'SUCCEEDED'
      || (attempt.verifiedAt && attempt.status !== 'PENDING')) return res.sendStatus(409);
  if (completing.has(req.params.id)) return res.sendStatus(409);
  completing.add(req.params.id);
  try {
  const callback = fixture.callback(attempt, outcome, prior ? { id: prior.id } : {});
  // Historical Paymob fixture is reachable only through this authenticated test route.
  try { await createExtraHoursHostedPaymentService({ provider: fixture.provider }).webhook(callback); res.sendStatus(200); }
  catch (error) { res.sendStatus(error.status || 503); }
  } finally { completing.delete(req.params.id); }
});
await startServer({ paymentProvider: fixture.provider });

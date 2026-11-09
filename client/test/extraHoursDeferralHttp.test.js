import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
import { User } from '../../server/src/models/User.js';
import { Student } from '../../server/src/models/Student.js';
import { createExtraHoursDeferralService } from '../../server/src/services/extraHoursDeferralService.js';
import { createExtraHoursDeferralEligibilityService } from '../../server/src/services/extraHoursDeferralEligibilityService.js';
import { createExtraHoursDeferralConfirmationRouter } from '../../server/src/routes/extraHoursDeferralConfirmationRoutes.js';
import { createExtraHoursDeferralRouter } from '../../server/src/routes/extraHoursDeferralRoutes.js';
import { issueCsrfToken } from '../../server/src/middleware/csrfProtection.js';

const serverRequire = createRequire(new URL('../../server/package.json', import.meta.url));
const express = serverRequire('express');
const mongoose = serverRequire('mongoose');

// Real client Axios/interceptors -> loopback HTTP -> actual protected routes and
// services. Persistence/billing are a synthetic rollback fixture, NOT MongoDB.
test('frontend resource API confirms, rejects replay, and refreshes through actual backend HTTP contracts', async t => {
  mock.method(mongoose, 'connect', () => assert.fail('No DB connections'));
  mock.method(mongoose.Connection.prototype, 'openUri', () => assert.fail('No DB connections'));
  mock.method(mongoose, 'startSession', () => assert.fail('No real DB sessions'));
  t.after(() => mock.restoreAll());
  const requestId = '1'.repeat(24), studentId = '2'.repeat(24), userId = '3'.repeat(24), at = new Date('2030-01-01T00:00:00Z');
  let state = { request: { _id: requestId, studentId, academicTermId: '4'.repeat(24), updatedAt: at,
    requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED', paymentChoice: 'PAY_LATER', paymentChoiceConfirmedAt: at,
    approvedTotalCost: 600.25, settlementStatus: 'PAYMENT_PENDING', settlementOption: null }, ledger: [], posting: null };
  mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => ({ _id: userId, role: 'STUDENT', accountStatus: 'ACTIVE' }) }) }));
  mock.method(Student, 'findOne', () => ({ select: () => ({ lean: async () => ({ _id: studentId, studentType: 'ADVISING' }) }) }));
  const billing = { transactional: true,
    async nextInstallment() { return { studentId, reference: 'SYNTHETIC-INSTALLMENT', dueAt: at, currency: 'EGP', acceptsExtraHours: true }; },
    async postExtraHours(args) {
      const posting = { studentId, reference: 'SYNTHETIC-CHARGE', installmentReference: args.installmentReference,
        amountPiasters: args.amountPiasters, currency: 'EGP', postingKey: args.postingKey, outstanding: true, dueAt: at };
      args.session.draft.posting = posting; return posting;
    },
    async readDeferredCharge() { return state.posting; },
  };
  const execution = createExtraHoursDeferralService({ billing, now: () => at, runTransaction: async work => {
    const draft = structuredClone(state);
    const result = await work({ session: { draft },
      request: async (id, owner) => id === requestId && owner === studentId ? structuredClone(draft.request) : null,
      operations: async () => draft.ledger,
      async claim() { Object.assign(draft.request, { settlementStatus: 'DEFERRED_TO_NEXT_INSTALLMENT', settlementOption: 'NEXT_UNIVERSITY_INSTALLMENT' }); return true; },
      async record(record) { draft.ledger.push(record); },
    }); state = draft; return result;
  } });
  const readService = createExtraHoursDeferralEligibilityService({ billing,
    requests: { findOne: filter => ({ select: () => ({ lean: async () => filter._id === requestId && filter.studentId === studentId ? structuredClone(state.request) : null }) }) },
    financialRecords: { findOne: () => ({ select: () => ({ lean: async () => structuredClone(state.ledger[0] || null) }) }), countDocuments: async () => state.ledger.length },
  });
  const app = express(); app.use(express.json());
  const session = { userId, csrfToken: 'synthetic-csrf', save(callback) { callback(); } };
  app.use((req, _res, next) => { req.session = req.get('cookie') === 'req92test=yes' ? session : {}; next(); });
  app.get('/api/auth/csrf-token', issueCsrfToken);
  app.use('/api/extra-hours-payments', createExtraHoursDeferralRouter({ service: readService }));
  app.use('/api/extra-hours-payments', createExtraHoursDeferralConfirmationRouter({ service: execution }));
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    return res.status(error.status || 500).json({ error: { code: error.code, message: error.message } });
  });
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const root = fileURLToPath(new URL('../', import.meta.url));
  const vite = await createServer({ root, configFile: `${root}vite.config.js`, envDir: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
  t.after(() => vite.close());
  const { default: api } = await vite.ssrLoadModule('/src/api/http.js');
  const { getDeferralEligibility, confirmDeferral } = await vite.ssrLoadModule('/src/api/extraHoursDeferrals.js');
  api.defaults.baseURL = `http://127.0.0.1:${server.address().port}/api`;
  api.defaults.adapter = 'http'; api.defaults.proxy = false;
  api.defaults.headers.common.Cookie = 'req92test=yes';
  api.defaults.headers.common.Origin = `http://localhost:${server.address().port}`;
  // Reject any accidental external URL before the HTTP adapter can use it.
  api.interceptors.request.use(config => {
    assert.equal(config.baseURL, api.defaults.baseURL);
    assert.ok(config.url.startsWith('/')); return config;
  });
  assert.equal((await getDeferralEligibility(requestId)).installmentReference, 'SYNTHETIC-INSTALLMENT');
  const result = await confirmDeferral(requestId);
  assert.equal(result.amountPiasters, 60025); assert.equal(state.ledger.length, 1);
  assert.equal((await getDeferralEligibility(requestId)).postingVerified, true);
  await assert.rejects(confirmDeferral(requestId), error => error.response.status === 409);
  assert.equal(state.ledger.length, 1);
  delete api.defaults.headers.common.Cookie;
  await assert.rejects(getDeferralEligibility(requestId), error => error.response.status === 401);
});

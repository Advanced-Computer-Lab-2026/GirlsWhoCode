# Requirement 92 completion audit — 2026-11-09

Continues branch `feature/req-92-extra-hours-deferred-payment` at `8a84d90`.
This audit supersedes historical test counts and preview-only statements in the
earlier Requirement 92 documents. Existing implementation was retained.

## Official workflow and result

`server/evaluation/sources.json`, requirement 92, requires an outstanding charge
linked to the next installment, immediate activation of approved hours/courses,
and no wallet or gateway charge. Requirements 83, 87, 88 and 90 establish the
Advisor request, Coordinator approval, student review and payment timing steps.
Neither Requirement 91 nor 94 is needed to defer.

The installed Chrome browser exercised the normal frontend and normal backend
against an owned disposable local MongoDB replica set. Its isolated database
started with **zero ExtraHoursRequest records**. Fictional Advisor and Coordinator
accounts logged in through the normal UI: Advisor selected the assigned student,
term and one new-course hour; Coordinator reviewed and approved EGP 800 with a
response note. The Advising Student used sidebar navigation, selected and
confirmed Pay Later, followed the rendered installment-review link, reviewed
EGP 800 and installment DEMO-92-FIRST due 2099-01-15, acknowledged and confirmed.

Persisted results: one OUTSTANDING charge for 80000 piasters, linked to that
student's correct term/installment; one SUCCEEDED DEFERRED_CHARGE ledger entry;
PAY_LATER and DEFERRED_TO_NEXT_INSTALLMENT with one matching history event.
The existing course/hour authorization policy rejected the request before
settlement and accepted it after commit. Schedule and slot assignments remained
unchanged. Refresh retained the verified outstanding charge and removed submission;
a duplicate POST returned 409. Wallet stayed EGP 1000; no PAYMENT_ATTEMPT was
created. Browser network checks observed no wallet/gateway mutation, and there
were no uncaught browser exceptions. The test never initiates an external payment.

## Changes in this audit

- Updated deferred-review wording to reflect the implemented workflow and explain
  server revalidation; removed obsolete Stage 1 and integration-contract wording.
- Corrected the confirmation form's stale activation comment.
- Browser tests now follow the actual deferral link, verify the due date, check
  uncaught exceptions and detect wallet/gateway mutation calls.
- Full role-workflow test verifies the persisted charge's OUTSTANDING status,
  student ownership, academic term, installment reference and exact due instant.
- Added real normal-route rejection checks for cancelled, pending and rejected
  requests, including unchanged request, wallet, ledger and charge collections.
- Reviewed and preserved all six previously untracked frontend test files.
  They are included in the frontend wildcard run and remain available for the
  eventual commit; no staging or commit was performed.

Changed tracked implementation/test files:
`client/src/features/extra-hours-payment/DeferredPaymentPanel.jsx`,
`client/src/features/extra-hours-payment/DeferralConfirmationForm.jsx`,
`client/test/extraHoursDeferredPayment.test.js`,
`server/test/helpers/req92DemoBrowser.mjs`,
`server/test/req92FullWorkflowReplicaSet.integration.test.js`, and
`server/test/req92NormalAppReplicaSet.integration.test.js`.
Documentation: this report and `requirement-92-extra-hours-deferred-payment.md`.
Retained frontend tests: `extraHoursActions.test.js`,
`extraHoursDetailsPaymentChoice.test.js`, `extraHoursEligibilitySnapshot.test.js`,
`extraHoursListPresentation.test.js`, `req92LocalProxy.test.js`, and
`studentExtraHours.test.js`, all under `client/test/`.

## Actual verification

| Check | Result |
| --- | --- |
| `node --test server/test/*.test.js` | 720 passed, 0 failed, 4 opt-in suites skipped |
| `node --test client/test/*.test.js` | 182 passed, 0 failed, 0 skipped |
| Owned replica-set runner, with installed Chrome | 28 passed, 0 failed, 0 skipped; all four opt-in suites executed |
| Affected frontend panel tests after wording changes | 10 passed, 0 failed |
| `npm run build --workspace=client` after changes | Passed |
| ESLint on changed frontend source and panel test | Passed |
| `git diff --check` | Passed |

Raw output is in `Reports/req-92-{backend,frontend,frontend-affected,replica-browser,build,lint}-results.txt`.
Expected negative API scenarios emit error stacks in the replica-set log;
the runner's final result is 28 passed, zero failures. Initial sandbox runs hit
process-spawn EPERM; authorized local execution resolved that. The default Vite
production build passed; the initially attempted `--configLoader runner` build
failed in dependency evaluation inside the sandbox. No dependency changes were
needed. The lint command uses the installed client ESLint executable directly.

Real database checks cover earliest eligible installment selection and ties,
foreign owners/terms, overdue/closed/disabled records, exact piaster precision,
forged amounts, CSRF/session/role guards, missing installments, unique indexes,
same-request concurrency, shared-installment transaction retries, rollback,
duplicate rejection and conflicts with wallet/gateway reservations. Financial
posting, ledger, history and request status remain one MongoDB transaction.

The runner verified the retained mongod executable SHA-256
`a8dd02ace2f649ff6cfd0b3ee3c6081b9e93b57fe5fc1719ba02252bca132111`,
then checked its owned process PID/dbpath before replica-set initialization.
Only 127.0.0.1:27099 and random disposable databases were used. Suite cleanup
dropped those databases and stopped the owned processes; port 27099 was free
afterward. MongoDB logs/storage remain in the runner-created temporary directory.
No shared Atlas database or real account was accessed.

## Readiness and external dependencies

Requirement 92 is implemented and verified end-to-end for the existing explicitly
activated isolated local application. Changes are ready for review and a commit
and push **only after user approval**. Production/shared activation remains
disabled. A production rollout still needs an authoritative university installment
source and approved selection policy, reviewed provisioning, deployed unique
indexes, and deployment/security activation. The local flag intentionally rejects
remote databases and production runtime; successful fictional tests do not fulfill
those external deployment dependencies. No Paymob, Requirement 91 payment method,
Requirement 94 receipt download or automatic slot assignment was introduced.

Both unrelated Requirement 117 reports are preserved byte-for-byte:

- backend: `5EA2ECDDF97FF6768F471860A9714F1F25708225D7556DCFE611B7ECB6F8AA63`
- regression: `903283B66CDDDB2BDCD64BBBDDF0FED1C4187AF08903AD96844BA9A2F4D70C19`

No reset, merge, commit, push or PR was performed. Existing local provisioning
and activation commands remain in `requirement-92-normal-application.md`.

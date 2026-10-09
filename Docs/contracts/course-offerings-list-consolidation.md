# Shared Course Offering list: Requirements 23 and 27–29

Karen reports explicit approval from Yasmine Ahmed El Sayed, owner of Requirements
27–29, to consolidate the duplicate GET and permit Coordinators to list both
published and unpublished offerings.

GET /api/course-offerings is served only by courseOfferingsRoutes.js, using
courseOfferingsController.js and courseOfferingsService.js. The explicit term,
strict validation, pagination, calculated capacities, instructor enrichment and
missing-term 404 remain unchanged. The canonical response keeps courseId as an ID
string and adds creditHours to its separate course object.

Authenticated active Administrators and Coordinators may list. Individual details,
creation, updates, deletion and publication remain Administrator-only. Mutations
require shared session-bound CSRF and origin validation. No publication or deletion
business rule is changed.

client/src/api/courseOfferings.js adapts the canonical list response for the existing
Administrator publication table and Coordinator template selection page: courseId
becomes the populated course object (or null for a missing reference). The adapter
does not mutate the original envelope, slots or pagination. Req23's API remains
unchanged. The old GET registration is removed; the publication PATCH remains.

Standard schedule template services are unchanged: drafts may reference unpublished
offerings; publishing requires every referenced offering to be published. Tests use
injected/model-mocked data and real security middleware, not a shared MongoDB.

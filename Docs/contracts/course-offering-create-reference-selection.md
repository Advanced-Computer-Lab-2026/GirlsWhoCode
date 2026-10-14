# Course Offering creation: reference selectors

Requirement 22 retains the existing Administrator-only POST contract. Courses,
terms and slot instructors are selected by readable labels; their canonical IDs
are submitted unchanged. No accounts or reference records are created.

## Lookup APIs

- Existing `GET /api/courses?page=1&pageSize=100`: Administrator catalogue list.
- Existing `GET /api/academic-terms`: authenticated academic-term list.
- Added `GET /api/course-offerings/lookups/instructors?page=1&pageSize=20`:
  shared session authentication and Administrator authorization, strict empty
  body/params and pagination query validation (pageSize maximum 100).
  Response: `{data:[{_id,fullName}],meta:{page,pageSize,total,totalPages}}`.
  Records are sorted by fullName and _id. Only canonical Instructor records are
  returned. The endpoint reads data; it creates no records or indexes.

The frontend loads all catalogue/instructor pages with cancellation and offers
dropdowns without separate search inputs. Selected instructors remain visible
as removable name chips and cannot be selected twice. Academic terms
display their canonical season and academicYear. Instructor selection supports
multiple names per slot; IDs are stored as an array. Existing update forms still
support their original input representation.

The canonical Instructor model and Final Schema define only _id/fullName and
explicitly state instructors are not system users. Email search cannot be
implemented from this schema. No User relationship or email field is inferred.
An approved shared schema/interface decision is needed if instructor emails are
required later.

Successful creation navigates to `/admin/course-offerings/view` with termId and
offeringId query parameters and a success message in navigation state. The view
already loads that term and selected offering. Failed creation preserves values
and displays the existing structured errors. The pending request prevents
duplicate submission. Server-side validation and session/CSRF enforcement remain
unchanged.

No Requirement 24 behavior, publication/deletion policy change, dependencies,
shared security changes or database mutations are introduced by the selectors.

# LegalLens_backend — isobar — agent index

> Auto-generated map of this codebase. Use it to scope reads before changing code.
> The short version for every session is `BRIEF.md` in this folder: conventions, quality bar, hotspots.
> Full data: `graph.json` in this folder. Regenerate: `isobar . --format json` (`codegraph` works too).
> Quick lookup: `isobar query --file PATH` · read list with the linking lines: `isobar bundle --file PATH`

## Summary
- **89** files · **197** import edges · **5** orphans · **9** not reached from an entry point
- Stack: JavaScript / Node + Python · languages: javascript 71, python 18
- Imports checked by the typescript 5.9.3 compiler for 71 files (exact resolution; type-only imports told apart); patterns for 18
- Git: `726bc01`

## How to use with Cursor / Claude

1. Before changing a file, run `isobar query --file PATH` or look up `graph.json` (`imports` + `imported_by`).
2. Load the target file plus **1-hop neighbors** — usually enough for refactors.
3. `@`-mention specific paths from this index instead of whole directories.
4. Check **hubs** before editing widely-imported modules; check **cross-module** edges before moving code across packages.
5. Use `isobar bundle --file PATH` for a minimal ordered read list. It prints the exact line that connects each neighbor (`links` in graph.json), so you can often read those lines instead of whole files.
6. `type_only` imports don't run, but changing those types can still break the importer at compile time.

## Conventions (mined from the code)

Rules hold in 90%+ of cases, "mostly" in 75–90%. Exceptions are the files that break them; the full list is in graph.json.

- **rule** · Models never import services: all 21 imports between them go services → models. Example: `backend-server/src/services/fileRetention.service.ts`.
- **rule** · Services never import controllers: all 14 imports between them go controllers → services. Example: `backend-server/src/controllers/case.controller.ts`.
- **rule** · Middleware never import route files: all 13 imports between them go route files → middleware. Example: `backend-server/src/routes/case.routes.ts`.
- **rule** · Utils never import services: all 12 imports between them go services → utils. Example: `backend-server/src/services/fileRetention.service.ts`.
- **rule** · Utils never import controllers: all 8 imports between them go controllers → utils. Example: `backend-server/src/controllers/case.controller.ts`.
- **rule** · Controllers never import route files: all 8 imports between them go route files → controllers. Example: `backend-server/src/routes/case.routes.ts`.
- **rule** · Services never import route files: all 8 imports between them go route files → services. Example: `Image-forensics/src/routes/analysis_router.py`.
- **rule** · Only Image-forensics/ import io: 9 of 9 files that use it. Example: `Image-forensics/src/routes/analysis_router.py`.
- **rule** · Only Image-forensics/ import PIL: 9 of 9 files that use it. Example: `Image-forensics/src/routes/analysis_router.py`.
- **rule** · Only Image-forensics/ import cv2: 8 of 8 files that use it. Example: `Image-forensics/src/routes/analysis_router.py`.
- **rule** · Only Image-forensics/ import numpy: 8 of 8 files that use it. Example: `Image-forensics/src/routes/analysis_router.py`.
- **rule** · Controllers export by name, with no default export: 8 of 8. Example: `backend-server/src/controllers/case.controller.ts`.
- **rule** · Middleware export by name, with no default export: 5 of 5. Example: `backend-server/src/middleware/upload.middleware.ts`.
- **rule** · Models export by name, with no default export: 10 of 10. Example: `backend-server/src/models/notification.model.ts`.
- **mostly** · Modules export by name, with no default export: 4 of 5. Example: `backend-server/src/validators/organization.validator.ts`. Exceptions: `backend-server/src/app.ts`.
- **rule** · Route files have a default export: 8 of 8. Example: `backend-server/src/routes/case.routes.ts`.
- **rule** · Services export by name, with no default export: 13 of 13. Example: `backend-server/src/services/fileRetention.service.ts`.
- **rule** · Files in backend-server/src/services/ are named *.service: 13 of 13. Example: `backend-server/src/services/fileRetention.service.ts`.
- **rule** · Files in backend-server/src/models/ are named *.model: 10 of 10. Example: `backend-server/src/models/notification.model.ts`.
- **rule** · Files in Image-forensics/src/services/ are named *_service: 9 of 9. Example: `Image-forensics/src/services/compression_service.py`.
- **rule** · Files in backend-server/src/controllers/ are named *.controller: 8 of 8. Example: `backend-server/src/controllers/case.controller.ts`.
- **rule** · Files in backend-server/src/routes/ are named *.routes: 8 of 8. Example: `backend-server/src/routes/case.routes.ts`.

## Refactoring candidates (highest priority first)

22 functions have something to fix. Time complexity is estimated from loop structure: O(1) 211, O(n) 22, O(n log n) 14, O(n²) 9, O(n³) or more 1. Priority weighs severity by how often the file changes.

- `backend-server/src/services/file.service.ts:57` `FileService.uploadFiles` O(n) — Awaiting inside a loop: If the calls don't depend on each other, start them together with await Promise.all(items.map(…)), in batches for long lists. Keep the loop only if order or rate limits require it. · Too much logic in one function: Split it into steps: give each block that does one job its own well-named function, and keep this one as the short sequence of steps. · A 152-line function: Split it by responsibility: loading, deciding and saving usually belong in separate functions.
- `backend-server/src/services/forensics.service.ts:98` `ForensicsService.analyzeFile` O(n log n) — Too much logic in one function: Split it into steps: give each block that does one job its own well-named function, and keep this one as the short sequence of steps. · A 249-line function: Split it by responsibility: loading, deciding and saving usually belong in separate functions.
- `Image-forensics/src/services/noise_service.py:706` `run_noise_analysis` O(n) — An if / else-if chain of 4: Replace the if / elif chain with a dict from each case to its value or handler, or with early returns that each handle one case. · A 185-line function: Split it by responsibility: loading, deciding and saving usually belong in separate functions.
- `Image-forensics/src/services/lighting_shadow_service.py:120` `run_lighting_shadow` O(n) — Too much logic in one function: Split it into steps: give each block that does one job its own well-named function, and keep this one as the short sequence of steps. · A 102-line function: Split it by responsibility: loading, deciding and saving usually belong in separate functions.
- `Image-forensics/src/services/report_service.py:39` `generate_report` O(n·m) — Nested 5 levels deep: Return early for the error and edge cases (guard clauses), and move the innermost block into its own named function. · A 227-line function: Split it by responsibility: loading, deciding and saving usually belong in separate functions.
- `Image-forensics/src/services/copy_move_service.py:65` `run_copy_move` O(n·m) — Too much logic in one function: Split it into steps: give each block that does one job its own well-named function, and keep this one as the short sequence of steps. · A 131-line function: Split it by responsibility: loading, deciding and saving usually belong in separate functions.
- `reverse_image_search.py:17` `perform_reverse_image_search` O(n) — Too much logic in one function: Split it into steps: give each block that does one job its own well-named function, and keep this one as the short sequence of steps. · A 133-line function: Split it by responsibility: loading, deciding and saving usually belong in separate functions. · 6 parameters: Group related parameters into a dataclass (or TypedDict), or make them keyword-only (def f(*, a, b)) so calls name them.
- `backend-server/src/services/forensics.service.ts:405` `ForensicsService.mapPythonModule` O(n) — Too much logic in one function: Split it into steps: give each block that does one job its own well-named function, and keep this one as the short sequence of steps.
- `Image-forensics/src/services/reverse_image_search_service.py:23` `run_reverse_image_search` O(n) — Too much logic in one function: Split it into steps: give each block that does one job its own well-named function, and keep this one as the short sequence of steps. · A 129-line function: Split it by responsibility: loading, deciding and saving usually belong in separate functions. · 6 parameters: Group related parameters into a dataclass (or TypedDict), or make them keyword-only (def f(*, a, b)) so calls name them.
- `Image-forensics/src/services/compression_service.py:58` `run_compression_analysis` O(n·m) — Too much logic in one function: Split it into steps: give each block that does one job its own well-named function, and keep this one as the short sequence of steps. · A 117-line function: Split it by responsibility: loading, deciding and saving usually belong in separate functions.
- `backend-server/src/services/report.service.ts:15` `ReportService.generateCaseReportSummary` O(n·m) — Lookup inside a loop: Build a Map (or Set) from `forensicResults` once before the loop, keyed by what you look up, and replace `forensicResults.find()` with a .get() / .has(). · A 125-line function: Split it by responsibility: loading, deciding and saving usually belong in separate functions.
- `backend-server/src/services/organization.service.ts:136` `OrganizationService.listOrganizations` O(n log n) — Awaiting inside a loop: If the calls don't depend on each other, start them together with await Promise.all(items.map(…)), in batches for long lists. Keep the loop only if order or rate limits require it.
- `backend-server/src/services/reverseSearch.service.ts:15` `ReverseSearchService.search` O(n) — Many paths through one function: Move groups of checks into helpers (or a validation schema), so each function has a few paths. · A 110-line function: Split it by responsibility: loading, deciding and saving usually belong in separate functions.
- `Image-forensics/src/services/metadata_service.py:53` `run_metadata_analysis` O(n) — Too much logic in one function: Split it into steps: give each block that does one job its own well-named function, and keep this one as the short sequence of steps.
- `backend-server/src/services/fileRetention.service.ts:52` `FileRetentionService.purgeExpiredCloudinaryAssets` O(n) — Awaiting inside a loop: If the calls don't depend on each other, start them together with await Promise.all(items.map(…)), in batches for long lists. Keep the loop only if order or rate limits require it.
- `Image-forensics/src/routes/analysis_router.py:52` `analyze_image` O(1) — A 113-line function: Split it by responsibility: loading, deciding and saving usually belong in separate functions.
- `backend-server/src/services/case.service.ts:129` `CaseService.updateCase` O(1) — Too much logic in one function: Split it into steps: give each block that does one job its own well-named function, and keep this one as the short sequence of steps.
- `Image-forensics/src/services/ela_service.py:42` `run_ela` O(n·m) — Too much logic in one function: Split it into steps: give each block that does one job its own well-named function, and keep this one as the short sequence of steps.
- `Image-forensics/src/services/splicing_service.py:18` `run_splicing_detection` O(n·m) — A 120-line function: Split it by responsibility: loading, deciding and saving usually belong in separate functions.
- `backend-server/src/services/forensics.service.ts:27` `ForensicsService.computeFusionScore` O(n) — Many paths through one function: Move groups of checks into helpers (or a validation schema), so each function has a few paths.

Before refactoring one of these, read its step-by-step guide in `graph.json` (`refactor[i].guide`: the blocks that carry the complexity, ordered steps with lines and before / after sketches, and the checks).

## Design patterns in use

Found by their code signature ("structure") or only by names and folders ("naming"). Follow the same pattern for similar new code.

- **Schema validation (DTOs)** (architecture, structure) — 4 files: `backend-server/src/validators/auth.validator.ts:4`, `backend-server/src/validators/case.validator.ts:4`
- **Layered architecture** (architecture, structure) — route → controller → service → middleware → model → util
- **Singleton** (creational, structure) — 10 files: `backend-server/src/models/auditLog.model.ts:17`, `backend-server/src/models/case.model.ts:21`
- **Middleware chain** (structural, structure) — 1 file: `backend-server/src/middleware/auth.middleware.ts:13`, `backend-server/src/middleware/auth.middleware.ts:118`
- **Iterator / generator** (behavioral, structure) — 1 file: `Image-forensics/src/app.py:10`

## Authentication and security

- **Tokens:** Issues JWTs (jsonwebtoken) — HS256, the library’s default · expires in ENV.JWT_EXPIRES_IN as jwt.SignOptions[expiresIn] (`backend-server/src/middleware/auth.middleware.ts:59`)
- **Tokens:** Issues JWTs (jsonwebtoken) — HS256, the library’s default · expires in ENV.JWT_EXPIRES_IN as any (`backend-server/src/services/auth.service.ts:167`)
- **Tokens:** Verifies JWTs (jsonwebtoken) — algorithms not pinned (inferred from the key type) (`backend-server/src/middleware/auth.middleware.ts:36`)
- **Passwords:** bcrypt — cost factor 10 (`backend-server/src/scripts/seed.ts:26`, `backend-server/src/services/auth.service.ts:62` +5)
- **Passwords:** bcrypt — cost from a generated salt (`backend-server/src/services/auth.service.ts:63`, `backend-server/src/services/auth.service.ts:113` +4)
- **Passwords:** bcrypt — passwords checked with bcrypt.compare (`backend-server/src/services/auth.service.ts:154`)
- **Access control:** Where authentication is enforced — router.use(…requireAuth, requireVerifiedBarId…) (`backend-server/src/routes/case.routes.ts:19`, `backend-server/src/routes/file.routes.ts:13` +2)
- **Access control:** Where authentication is enforced — router.use(…requireAuth…) (`backend-server/src/routes/audit.routes.ts:8`, `backend-server/src/routes/notification.routes.ts:7` +1)
- **Access control:** Role / permission checks — requireAuth() (`backend-server/src/middleware/auth.middleware.ts:13`)
- **Access control:** Role / permission checks — requireRoles() (`backend-server/src/middleware/auth.middleware.ts:94`)
- **Encryption:** Tokens stored as SHA256 hashes — the raw token is never stored (`backend-server/src/services/auth.service.ts:280`, `backend-server/src/services/auth.service.ts:312`)
- **Randomness:** Secure random values — crypto.randomBytes / randomUUID (a CSPRNG) (`backend-server/src/scripts/seed.ts:28`, `backend-server/src/scripts/seed.ts:56` +16)

## Entry points

- `backend-server/src/scripts/run-with-forensics.ts` — backend-server/package.json:8 "start": "tsx src/scripts/run-with-forensics.ts",
- `backend-server/src/server.ts` — backend-server/package.json:9 "start:api": "tsx src/server.ts",
- `backend-server/src/scripts/seed.ts` — backend-server/package.json:15 "seed": "tsx src/scripts/seed.ts",
- `backend-server/src/scripts/install-python.ts` — backend-server/package.json:16 "install:python": "tsx src/scripts/install-python.ts",
- `reverse_image_search.py` — reverse_image_search.py:195 if __name__ == "__main__":

## HTTP endpoints

- `GET /` in `Image-forensics/src/app.py`
- `POST /analyze` in `Image-forensics/src/routes/analysis_router.py`
- `POST /report` in `Image-forensics/src/routes/analysis_router.py`
- `GET /` in `backend-server/src/app.ts`
- `USE /api` in `backend-server/src/app.ts` → `backend-server/src/routes/index.ts`
- `GET /cases/:caseId/history` in `backend-server/src/routes/audit.routes.ts` → `backend-server/src/controllers/audit.controller.ts`
- `GET /audit-logs` in `backend-server/src/routes/audit.routes.ts` → `backend-server/src/config/constants.ts`
- `POST /register` in `backend-server/src/routes/auth.routes.ts` → `backend-server/src/validators/auth.validator.ts`
- `POST /register-independent` in `backend-server/src/routes/auth.routes.ts` → `backend-server/src/validators/auth.validator.ts`
- `POST /login` in `backend-server/src/routes/auth.routes.ts` → `backend-server/src/validators/auth.validator.ts`
- `POST /forgot-password` in `backend-server/src/routes/auth.routes.ts` → `backend-server/src/validators/auth.validator.ts`
- `POST /reset-password` in `backend-server/src/routes/auth.routes.ts` → `backend-server/src/validators/auth.validator.ts`
- `POST /logout` in `backend-server/src/routes/auth.routes.ts` → `backend-server/src/controllers/auth.controller.ts`
- `GET /me` in `backend-server/src/routes/auth.routes.ts` → `backend-server/src/controllers/auth.controller.ts`
- `POST /users/:userId/verify-bar-id` in `backend-server/src/routes/auth.routes.ts` → `backend-server/src/config/constants.ts`
- `POST /users/:userId/reset-password` in `backend-server/src/routes/auth.routes.ts` → `backend-server/src/config/constants.ts`
- `POST /` in `backend-server/src/routes/case.routes.ts` → `backend-server/src/validators/case.validator.ts`
- `GET /` in `backend-server/src/routes/case.routes.ts` → `backend-server/src/validators/case.validator.ts`
- `GET /:caseId` in `backend-server/src/routes/case.routes.ts` → `backend-server/src/controllers/case.controller.ts`
- `PATCH /:caseId` in `backend-server/src/routes/case.routes.ts` → `backend-server/src/validators/case.validator.ts`
- `DELETE /:caseId` in `backend-server/src/routes/case.routes.ts` → `backend-server/src/validators/case.validator.ts`
- `POST /cases/:caseId/files` in `backend-server/src/routes/file.routes.ts` → `backend-server/src/middleware/upload.middleware.ts`
- `GET /cases/:caseId/files` in `backend-server/src/routes/file.routes.ts` → `backend-server/src/controllers/file.controller.ts`
- `GET /files/:fileId/preview` in `backend-server/src/routes/file.routes.ts` → `backend-server/src/controllers/file.controller.ts`
- `GET /files/:fileId` in `backend-server/src/routes/file.routes.ts` → `backend-server/src/controllers/file.controller.ts`
- `DELETE /files/:fileId` in `backend-server/src/routes/file.routes.ts` → `backend-server/src/controllers/file.controller.ts`
- `POST /files/:fileId/analyze` in `backend-server/src/routes/forensics.routes.ts` → `backend-server/src/validators/forensic.validator.ts`
- `GET /files/:fileId/forensics` in `backend-server/src/routes/forensics.routes.ts` → `backend-server/src/controllers/forensics.controller.ts`
- `GET /cases/:caseId/forensics` in `backend-server/src/routes/forensics.routes.ts` → `backend-server/src/controllers/forensics.controller.ts`
- `POST /files/:fileId/reverse-search` in `backend-server/src/routes/forensics.routes.ts` → `backend-server/src/controllers/forensics.controller.ts`
- `GET /files/:fileId/reverse-search` in `backend-server/src/routes/forensics.routes.ts` → `backend-server/src/controllers/forensics.controller.ts`
- `GET /health` in `backend-server/src/routes/index.ts`
- `USE /auth` in `backend-server/src/routes/index.ts` → `backend-server/src/routes/auth.routes.ts`
- `USE /cases` in `backend-server/src/routes/index.ts` → `backend-server/src/routes/case.routes.ts`
- `USE /` in `backend-server/src/routes/index.ts` → `backend-server/src/routes/file.routes.ts`
- `USE /` in `backend-server/src/routes/index.ts` → `backend-server/src/routes/forensics.routes.ts`
- `USE /` in `backend-server/src/routes/index.ts` → `backend-server/src/routes/organization.routes.ts`
- `USE /` in `backend-server/src/routes/index.ts` → `backend-server/src/routes/notification.routes.ts`
- `USE /` in `backend-server/src/routes/index.ts` → `backend-server/src/routes/audit.routes.ts`
- `USE /` in `backend-server/src/routes/index.ts` → `backend-server/src/routes/report.routes.ts`
- `GET /notifications` in `backend-server/src/routes/notification.routes.ts` → `backend-server/src/controllers/notification.controller.ts`
- `PATCH /notifications/:notificationId/read` in `backend-server/src/routes/notification.routes.ts` → `backend-server/src/controllers/notification.controller.ts`
- `POST /notifications/read-all` in `backend-server/src/routes/notification.routes.ts` → `backend-server/src/controllers/notification.controller.ts`
- `POST /super-admin/organizations` in `backend-server/src/routes/organization.routes.ts` → `backend-server/src/config/constants.ts`
- `GET /super-admin/organizations` in `backend-server/src/routes/organization.routes.ts` → `backend-server/src/config/constants.ts`
- `GET /super-admin/organizations/:orgId` in `backend-server/src/routes/organization.routes.ts` → `backend-server/src/config/constants.ts`
- `PATCH /super-admin/organizations/:orgId` in `backend-server/src/routes/organization.routes.ts` → `backend-server/src/config/constants.ts`
- `GET /super-admin/storage-overview` in `backend-server/src/routes/organization.routes.ts` → `backend-server/src/config/constants.ts`
- `GET /super-admin/users` in `backend-server/src/routes/organization.routes.ts` → `backend-server/src/config/constants.ts`
- `PATCH /super-admin/users/:userId/quotas` in `backend-server/src/routes/organization.routes.ts` → `backend-server/src/config/constants.ts`
- `GET /organizations/my-org` in `backend-server/src/routes/organization.routes.ts` → `backend-server/src/config/constants.ts`
- `POST /organizations/lawyers` in `backend-server/src/routes/organization.routes.ts` → `backend-server/src/config/constants.ts`
- `GET /organizations/lawyers` in `backend-server/src/routes/organization.routes.ts` → `backend-server/src/config/constants.ts`
- `PATCH /organizations/lawyers/:userId` in `backend-server/src/routes/organization.routes.ts` → `backend-server/src/config/constants.ts`
- `DELETE /organizations/lawyers/:userId` in `backend-server/src/routes/organization.routes.ts` → `backend-server/src/config/constants.ts`
- `POST /cases/:caseId/export` in `backend-server/src/routes/report.routes.ts` → `backend-server/src/controllers/report.controller.ts`
- `GET /cases/:caseId/reports` in `backend-server/src/routes/report.routes.ts` → `backend-server/src/controllers/report.controller.ts`
- `GET /cases/:caseId/reports/:reportId/download` in `backend-server/src/routes/report.routes.ts` → `backend-server/src/controllers/report.controller.ts`

## Data access (files that talk to a database, API or storage directly)

- **axios**: `backend-server/src/services/cloudinary.service.ts`, `backend-server/src/services/forensics.service.ts`, `backend-server/src/services/reverseSearch.service.ts`
- **fetch**: `backend-server/test-search.js`
- **http**: `Image-forensics/src/services/reverse_image_search_service.py`, `backend-server/src/services/cloudinary.service.ts`, `backend-server/src/services/forensics.service.ts`, `backend-server/src/services/reverseSearch.service.ts`, `reverse_image_search.py`, `test_search.py`, `tests/test_reverse_image_search.py`
- **mongodb**: `backend-server/src/config/database.ts`, `backend-server/src/models/auditLog.model.ts`, `backend-server/src/models/case.model.ts`, `backend-server/src/models/file.model.ts`, `backend-server/src/models/forensicResult.model.ts`, `backend-server/src/models/notification.model.ts`, `backend-server/src/models/organization.model.ts`, `backend-server/src/models/report.model.ts`, `backend-server/src/models/reverseSearch.model.ts`, `backend-server/src/models/tokenBlacklist.model.ts`, `backend-server/src/models/user.model.ts`, `backend-server/src/scripts/seed.ts`
- **mongoose**: `backend-server/src/config/database.ts`, `backend-server/src/models/auditLog.model.ts`, `backend-server/src/models/case.model.ts`, `backend-server/src/models/file.model.ts`, `backend-server/src/models/forensicResult.model.ts`, `backend-server/src/models/notification.model.ts`, `backend-server/src/models/organization.model.ts`, `backend-server/src/models/report.model.ts`, `backend-server/src/models/reverseSearch.model.ts`, `backend-server/src/models/tokenBlacklist.model.ts`, `backend-server/src/models/user.model.ts`, `backend-server/src/scripts/seed.ts`

## HTTP routes this code serves

- `GET /` → `Image-forensics/src/app.py:38`
- `POST /api/analyze` → `Image-forensics/src/routes/analysis_router.py:51` ← `backend-server/src/services/forensics.service.ts:226`
- `POST /api/report` → `Image-forensics/src/routes/analysis_router.py:167`
- `GET /` → `backend-server/src/app.ts:22`
- `GET /api/cases/:param/history` → `backend-server/src/routes/audit.routes.ts:11`
- `GET /api/audit-logs` → `backend-server/src/routes/audit.routes.ts:14`
- `POST /api/auth/register` → `backend-server/src/routes/auth.routes.ts:19`
- `POST /api/auth/register-independent` → `backend-server/src/routes/auth.routes.ts:20`
- `POST /api/auth/login` → `backend-server/src/routes/auth.routes.ts:21`
- `POST /api/auth/forgot-password` → `backend-server/src/routes/auth.routes.ts:22`
- `POST /api/auth/reset-password` → `backend-server/src/routes/auth.routes.ts:23`
- `POST /api/auth/logout` → `backend-server/src/routes/auth.routes.ts:26`
- `GET /api/auth/me` → `backend-server/src/routes/auth.routes.ts:27`
- `POST /api/auth/users/:param/verify-bar-id` → `backend-server/src/routes/auth.routes.ts:30`
- `POST /api/auth/users/:param/reset-password` → `backend-server/src/routes/auth.routes.ts:39`
- `POST /api/cases` → `backend-server/src/routes/case.routes.ts:21`
- `GET /api/cases` → `backend-server/src/routes/case.routes.ts:22`
- `GET /api/cases/:param` → `backend-server/src/routes/case.routes.ts:23`
- `PATCH /api/cases/:param` → `backend-server/src/routes/case.routes.ts:24`
- `DELETE /api/cases/:param` → `backend-server/src/routes/case.routes.ts:25`
- `POST /api/cases/:param/files` → `backend-server/src/routes/file.routes.ts:16`
- `GET /api/cases/:param/files` → `backend-server/src/routes/file.routes.ts:19`
- `GET /api/files/:param/preview` → `backend-server/src/routes/file.routes.ts:22`
- `GET /api/files/:param` → `backend-server/src/routes/file.routes.ts:25`
- `DELETE /api/files/:param` → `backend-server/src/routes/file.routes.ts:28`
- `POST /api/files/:param/analyze` → `backend-server/src/routes/forensics.routes.ts:17`
- `GET /api/files/:param/forensics` → `backend-server/src/routes/forensics.routes.ts:20`
- `GET /api/cases/:param/forensics` → `backend-server/src/routes/forensics.routes.ts:23`
- `POST /api/files/:param/reverse-search` → `backend-server/src/routes/forensics.routes.ts:26`
- `GET /api/files/:param/reverse-search` → `backend-server/src/routes/forensics.routes.ts:27`
- `GET /api/health` → `backend-server/src/routes/index.ts:14`
- `GET /api/notifications` → `backend-server/src/routes/notification.routes.ts:9`
- `PATCH /api/notifications/:param/read` → `backend-server/src/routes/notification.routes.ts:10`
- `POST /api/notifications/read-all` → `backend-server/src/routes/notification.routes.ts:11`
- `POST /api/super-admin/organizations` → `backend-server/src/routes/organization.routes.ts:21`
- `GET /api/super-admin/organizations` → `backend-server/src/routes/organization.routes.ts:28`
- `GET /api/super-admin/organizations/:param` → `backend-server/src/routes/organization.routes.ts:34`
- `PATCH /api/super-admin/organizations/:param` → `backend-server/src/routes/organization.routes.ts:40`
- `GET /api/super-admin/storage-overview` → `backend-server/src/routes/organization.routes.ts:47`
- `GET /api/super-admin/users` → `backend-server/src/routes/organization.routes.ts:53`
- `PATCH /api/super-admin/users/:param/quotas` → `backend-server/src/routes/organization.routes.ts:59`
- `GET /api/organizations/my-org` → `backend-server/src/routes/organization.routes.ts:69`
- `POST /api/organizations/lawyers` → `backend-server/src/routes/organization.routes.ts:75`
- `GET /api/organizations/lawyers` → `backend-server/src/routes/organization.routes.ts:82`
- `PATCH /api/organizations/lawyers/:param` → `backend-server/src/routes/organization.routes.ts:88`
- `DELETE /api/organizations/lawyers/:param` → `backend-server/src/routes/organization.routes.ts:94`
- `POST /api/cases/:param/export` → `backend-server/src/routes/report.routes.ts:15`
- `GET /api/cases/:param/reports` → `backend-server/src/routes/report.routes.ts:18`
- `GET /api/cases/:param/reports/:param/download` → `backend-server/src/routes/report.routes.ts:19`

## HTTP calls this code makes

8 calls: 1 handled in this repo, external APIs: reverse-image-search1.p.rapidapi.com, 6 with a URL built at runtime.

- `GET (dynamic URL)` in `Image-forensics/src/services/reverse_image_search_service.py:100`
- `GET (dynamic URL)` in `backend-server/src/controllers/report.controller.ts:41`
- `GET (dynamic URL)` in `backend-server/src/services/file.service.ts:242`
- `POST /api/analyze` in `backend-server/src/services/forensics.service.ts:226` → `Image-forensics/src/routes/analysis_router.py:51`
- `GET (dynamic URL)` in `backend-server/test-search.js:21`
- `GET (dynamic URL)` in `reverse_image_search.py:95`
- `GET (dynamic URL)` in `test_search.py:25`

## Complexity hotspots (complex and often changed)

Complex code that changes often is where bugs tend to appear. Read these carefully before changing them; keep changes small (2025-11-18 to 2026-11-18).

- `Image-forensics/src/services/noise_service.py` — changed **3×** by 2 people, cognitive complexity 69 (worst function 24)
- `backend-server/src/services/forensics.service.ts` — changed **3×** by 1 person, cognitive complexity 62 (worst function 20)
- `backend-server/src/services/organization.service.ts` — changed **2×** by 1 person, cognitive complexity 71 (worst function 14)
- `backend-server/src/config/env.ts` — changed **6×** by 2 people, cognitive complexity 17 (worst function 17)
- `Image-forensics/src/services/report_service.py` — changed **2×** by 1 person, cognitive complexity 48 (worst function 48)
- `Image-forensics/src/services/copy_move_service.py` — changed **3×** by 2 people, cognitive complexity 29 (worst function 26)
- `backend-server/src/services/file.service.ts` — changed **3×** by 1 person, cognitive complexity 28 (worst function 18)
- `backend-server/src/services/auth.service.ts` — changed **3×** by 1 person, cognitive complexity 27 (worst function 9)
- `Image-forensics/src/services/compression_service.py` — changed **3×** by 2 people, cognitive complexity 25 (worst function 19)
- `Image-forensics/src/routes/analysis_router.py` — changed **6×** by 3 people, cognitive complexity 12 (worst function 8)

## Most complex functions

21 of 258 functions are over a limit (cognitive > 15, cyclomatic > 10, nesting > 4, > 100 lines or > 5 parameters).

- `Image-forensics/src/services/report_service.py:39` `generate_report` — cognitive 48, cyclomatic 23, nesting 5, 227 lines
- `Image-forensics/src/services/lighting_shadow_service.py:120` `run_lighting_shadow` — cognitive 40, cyclomatic 40, nesting 3, 102 lines
- `Image-forensics/src/services/copy_move_service.py:65` `run_copy_move` — cognitive 26, cyclomatic 15, nesting 3, 131 lines
- `Image-forensics/src/services/reverse_image_search_service.py:23` `run_reverse_image_search` — cognitive 25, cyclomatic 20, nesting 2, 129 lines
- `reverse_image_search.py:17` `perform_reverse_image_search` — cognitive 25, cyclomatic 20, nesting 2, 133 lines
- `Image-forensics/src/services/noise_service.py:706` `run_noise_analysis` — cognitive 24, cyclomatic 20, nesting 2, 185 lines
- `Image-forensics/src/services/metadata_service.py:53` `run_metadata_analysis` — cognitive 21, cyclomatic 21, nesting 2, 83 lines
- `backend-server/src/services/forensics.service.ts:98` `ForensicsService.analyzeFile` — cognitive 20, cyclomatic 26, nesting 1, 249 lines
- `backend-server/src/services/forensics.service.ts:405` `ForensicsService.mapPythonModule` — cognitive 20, cyclomatic 21, nesting 1, 39 lines
- `Image-forensics/src/services/compression_service.py:58` `run_compression_analysis` — cognitive 19, cyclomatic 15, nesting 3, 117 lines
- `Image-forensics/src/services/ela_service.py:42` `run_ela` — cognitive 18, cyclomatic 14, nesting 3, 98 lines
- `backend-server/src/services/file.service.ts:57` `FileService.uploadFiles` — cognitive 18, cyclomatic 11, nesting 2, 152 lines
- `backend-server/src/config/env.ts:1` `(top level)` — cognitive 17, cyclomatic 18, nesting 0, 35 lines
- `backend-server/src/services/case.service.ts:129` `CaseService.updateCase` — cognitive 17, cyclomatic 17, nesting 2, 82 lines
- `backend-server/src/middleware/auth.middleware.ts:13` `requireAuth` — cognitive 15, cyclomatic 15, nesting 2, 77 lines

## High fan-in hubs (most imported)

- `backend-server/src/config/constants.ts` — imported by **26** files
- `backend-server/src/config/env.ts` — imported by **12** files
- `backend-server/src/utils/apiResponse.ts` — imported by **12** files
- `backend-server/src/utils/logger.ts` — imported by **11** files
- `backend-server/src/services/audit.service.ts` — imported by **9** files
- `backend-server/src/middleware/auth.middleware.ts` — imported by **8** files
- `backend-server/src/models/file.model.ts` — imported by **7** files
- `backend-server/src/services/cloudinary.service.ts` — imported by **5** files
- `backend-server/src/middleware/validate.middleware.ts` — imported by **4** files
- `backend-server/src/models/case.model.ts` — imported by **4** files
- `backend-server/src/models/user.model.ts` — imported by **4** files
- `backend-server/src/services/access.service.ts` — imported by **4** files
- `backend-server/src/validators/auth.validator.ts` — imported by **4** files
- `backend-server/src/models/forensicResult.model.ts` — imported by **3** files
- `backend-server/src/services/forensics.service.ts` — imported by **3** files

## Not reached from any entry point (possibly unused)

- `Image-forensics/src/app.py`
- `Image-forensics/src/routes/analysis_router.py`
- `Image-forensics/src/services/compression_service.py`
- `Image-forensics/src/services/copy_move_service.py`
- `Image-forensics/src/services/ela_service.py`
- `Image-forensics/src/services/metadata_service.py`
- `Image-forensics/src/services/report_service.py`
- `Image-forensics/src/services/splicing_service.py`
- `backend-server/test-search.js`

## Orphans (no internal import edges)

- `backend-server/src/scripts/install-python.ts`
- `backend-server/src/scripts/run-with-forensics.ts`
- `backend-server/test-search.js`
- `test_search.py`
- `tests/__init__.py`

## Cross-module coupling

- `tests` → `Image-forensics` — **3** edges (`tests/evaluate_noise.py → Image-forensics/src/services/noise_service.py`; `tests/test_noise_service.py → Image-forensics/src/services/noise_service.py`; `tests/test_reverse_image_search.py → Image-forensics/src/services/reverse_image_search_service.py`)
- `tests` → `(root)` — **1** edges (`tests/test_reverse_image_search.py → reverse_image_search.py`)

## Folder groups

- `backend-server` — 71 files
- `Image-forensics` — 12 files
- `tests` — 4 files

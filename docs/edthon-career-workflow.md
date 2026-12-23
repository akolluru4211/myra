# EdThon contributions, reviews and Career Passports

This implementation is local only. The migration has been exercised against an isolated PostgreSQL-compatible test database; it has not been applied to production. No deployment, live registration changes or certificate emails were performed.

## Setup

Apply `supabase/migrations/20261223000002_edthon_career_workflow.sql` through the project's normal Supabase migration process, first against a staging database. It adds separate tables, indexes and invalidation triggers; it does not replace existing registration, submission, result or certificate tables. It uses the existing verified session and server database connection; no additional provider credentials are required.

The tables have RLS enabled and direct anonymous/authenticated access revoked. All reads and mutations use server-side identity, membership and assignment checks. Keep existing database credentials server-only.

## Organizer workflow

1. Open `/admin/ed-thon/reviews`. Check existing advertised judging rules before explicitly publishing the proposed rubric. Published criteria cannot be silently overwritten.
2. Assign an existing account as reviewer by email. Reviewers cannot review their own team. Assigned reviewers use `/ed-thon/reviews`; assignment does not grant admin access.
3. Students submit through the existing EdThon flow, then open `/ed-thon/career`. Solo participants and each team member record their own contribution, skills and described HTTPS evidence. A lead can draft another member's record but cannot confirm it for them.
4. Reviewers save drafts or submit reviews. Submission does not publish. Organizers separately approve publication. Internal notes stay private. Students see published project feedback and only their own individual feedback.
5. Use the existing event results controls to confirm participation or recognition. Scores never automatically issue awards or certificates.
6. After the student's contribution is confirmed, explicitly issue their Career Passport. Repeating issuance with unchanged facts returns the same issue. Changed facts create a new immutable version.
7. Students download their own PDF. Sharing is off by default; they may consent to generate a public link and QR code. A replacement link revokes the old one. Revocation does not alter previously downloaded files.

Contribution edits retain revision history and invalidate affected reviews. Published correction requests allow the student to correct their contribution after the ordinary event window. Reviewers must reload changed evidence before submitting another review. Previously issued passport snapshots remain unchanged; organizers can issue a new version.

## Privacy and exports

Public passports use a separate random token, stored only as a hash. Passport IDs do not grant public access. Public records omit structured email, phone, internal notes and unpublished reviews. Reviewer names require both reviewer consent and organizer permission. Students should avoid putting private contact details in free-text contribution fields before sharing.

PDFs contain selectable text, working evidence links, pagination and an optional QR pointing to the active public passport URL. Standard PDF fonts are used; complex-script names need an embedded multilingual font before promising full script coverage. Revoked or mismatched links are not embedded as QR codes.

Existing Career Evidence, Resume Studio and interview routes remain accessible from the workspace. These links do not silently import or invent career claims. Existing certificate and event email workflows remain separate.

## Verification

- `node --test test/edthon/career-workflow.test.cjs`: isolated database journey, permission denials, self-confirmation, rubric scoring, review publication/privacy, stale evidence, immutable/idempotent issuance, token rotation/revocation and PDF content/pagination.
- `npm run test:edthon`: existing registration, invitation, submission, mail and export regressions plus this workflow.
- `npm test`: existing unit/security/route regressions, including public-token routing and protected career routes.
- `npx tsc --noEmit` and `npm run build`: compilation checks.

Automated database tests are not a substitute for staging browser acceptance. Before release, verify student/lead/reviewer/organizer accounts on mobile and desktop, apply the migration to staging, and review the event's published criteria and recognition wording. No real student browser journey or live email delivery is claimed by the local tests.

Local results: 15 EdThon tests and 345 existing regression tests passed. The additional correction-window check also passed, covering a reviewer-requested correction saved as a draft and then confirmed after the deadline. TypeScript, focused ESLint and whitespace checks passed. A generated sample PDF was rendered for visual inspection.

The optimized Next.js production build completed successfully, including static generation and build traces. An initial UTF-8 source encoding failure was corrected before the successful build.

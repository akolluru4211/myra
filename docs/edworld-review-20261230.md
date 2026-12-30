# EdWorld review — 30 December 2026

## Commercial priority
Make one promise easy to understand and complete: build something real and explain your contribution. EdThon is the first acquisition campaign; the profile, passport, résumé and interview are the retention journey. Additional tools should support that journey rather than compete for dashboard space.

## Implemented
- EdThon organiser-issued certificates and latest Career Passports appear in the student's own profile without duplicate inserts or manual re-upload.
- Certificate PNG download checks the signed-in owner, verified membership, event and organiser decision. Draft, refunded, other-user and signed-out requests cannot download it.
- LinkedIn sharing provides a caption and opens LinkedIn. No automatic post, image upload, OAuth grant or new LinkedIn data access is introduced.
- Only an explicitly enabled, active public passport link matching the student's latest issue is included in their caption/share URL. Private certificate/API URLs are excluded.
- A student-controlled certificate upload cannot set its own EdWorld verified status.
- Phone controls stack; textarea text is 16px; controls are at least 44px tall and use the app's cream/forest/teal palette.

## Verification
- Default automated suite: 357 passed. This suite contains code/unit/integration simulations; its “E2E” labels do not prove live provider or browser operation.
- EdThon suite: 24 passed, including isolated database tests for ownership, result eligibility, latest-issue de-duplication, refunds and certificate provenance. Release follow-up adds real PNG rendering, server-bundle asset coverage and rendering the normal profile entry point without opening the editor.
- Lint: no warnings or errors. TypeScript check: passed.
- Local browser: 360px, 768px and 1440px widths; no horizontal page overflow. Caption copying confirmed. Normal external anchor targets and noopener/noreferrer checked. No LinkedIn post was published.
- Local responsive preview used temporary labelled sample content; the real contact page was restored, and no production records/accounts were created.
- Live signed-out route smoke check: 110 static page routes requested once, 108 resolved with HTTP 200 (including expected login redirects). `/mobile` and `/styleguide` returned intentional production-only 404s. No HTTP 5xx or detected unexpected-error page. Eighty routes ended at login, so this does not verify their signed-in features.

## Remaining launch gates
- A fresh student authentication/recovery and full normal-entry-point journey need an authenticated staging environment. The isolated checkout lacks local Supabase configuration; local session requests correctly report unavailable rather than bypassing authentication.
- The initial review kept profile/sharing changes local. The user subsequently authorised push and production deployment; the release follow-up includes explicit certificate asset tracing and bounded credential loading. Live results are recorded in the release handoff.
- The first live release exposed a placement issue inside the profile editor; the follow-up moves credentials into the normal view. Known QA registration names are excluded from student credentials/contribution workspaces without deleting their saved records. The production certificate renderer produced a valid downloadable PNG before QA display filtering was tightened.
- Live payment acceptance, certificate mail receipt, reviewer decisions and AI scoring were not performed by this review. Existing isolated regression coverage is not a substitute for those checks.
- Confirm Supabase quota/billing headroom and configured AI provider quota. Do not advertise 10,000 concurrent users until the separate load rehearsal in the launch plan passes.
- Native iOS/Android app testing and every individual website route are outside the completed browser checks; no whole-platform “bug-free” claim is made.

## Next highest-value work
1. Finish the real EdThon contribution → independent review → issued passport flow in staging, including mobile and expired-session recovery.
2. Instrument only the essential funnel: verified registration, slides submitted, project submitted, contribution confirmed, passport issued and share-button activation. Do not infer an actual LinkedIn post from opening LinkedIn.
3. Monitor slow queries, auth failures, DB quota and provider limits before promotion; use participant support questions to prioritise improvements.
4. Launch campus outreach and weekly project demonstrations using the four-week plan. Review actual completion and support data weekly before adding more features.

## Button style follow-up
The user requested style changes while retaining the palette. Shared actions, freelance navigation and EdThon controls now use consistent rounded geometry, 44–48px touch targets, readable labels and restrained interaction states. Colour tokens were not changed. Local browser checks at 360, 768 and 1440px confirmed 12px radii, 44px freelance action heights and no horizontal document overflow. Shared disabled/loading links no longer navigate. The default suite now has 359 passing checks; the 24 EdThon checks remain passing.

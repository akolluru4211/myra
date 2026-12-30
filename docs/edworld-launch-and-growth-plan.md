# EdWorld: product, launch and scale plan

## Product position
Help a student turn a real project into evidence they can explain to an employer. Lead with one complete journey: join EdThon → build → record an individual contribution → receive a review → download a credential → share or prepare for an interview.

Keep learning, project work and applying as the three dashboard entry points. Keep secondary tools in navigation. Avoid advertising every feature on the first screen, invented outcomes, employer endorsement or guaranteed placement.

## What students can share
- Participation certificates recognise participation after the organiser records a result. Winner certificates require the existing winner decision.
- A Career Passport describes individual work and published feedback; it is not an independent assessment of every skill or a job guarantee.
- Certificates and passports are available from the student's own profile. Public passport sharing remains opt-in and revocable.
- The LinkedIn action copies a suggested caption and opens LinkedIn. Students review the text, attach their downloaded image/PDF and publish themselves. A private download link must never enter a public post.

## Four-week marketing plan

| Week | Audience and action | Material | Success measure |
| --- | --- | --- | --- |
| 1 | Invite existing real participants and 5–10 campus organisers personally | Short mobile walkthrough, clear dates, free entry, team size and problem statements | Landing-page visits → registration started → verified team |
| 2 | Run two open Q&A sessions through the existing EdThon community | One explainer carousel and a 30-second project demo; answer common registration questions | Invitation acceptance and first PPT upload |
| 3 | Showcase consenting students' actual progress | A project problem, an obstacle, a working demo; no fabricated testimonials | Slide approvals → final submissions |
| 4 | Help participants explain and share their work | Career Passport walkthrough, caption template and interview practice | Confirmed contributions → issued passports → student-initiated shares |

Use Instagram for discovery, campus groups for questions and LinkedIn for proof of work. Link every campaign to the same EdThon registration page with a campaign tag. Do not send bulk outreach or publish students' photos, names or work without permission. No advertising spend is committed by this plan.

## Launch gates
1. Fresh email/password and Google sign-in, recovery and returning-session refresh work without weakening verification.
2. A lead can register, invite up to three teammates and see their verification state. Only the invited student can confirm their details.
3. A verified team submits slides; an authorised admin reviews them; only an approved team can submit its final project.
4. An independent assigned reviewer reviews the correct submission/contribution version. Published feedback and organiser recognition remain distinct.
5. Issued certificate downloads are owner-only. Passport links are disabled by default, can be revoked and exclude contact details.
6. Empty, loading and service-error states remain readable at 360px, 768px and desktop widths.
7. No fake/test fixture is counted as a real participant; exports and mail lists are privately reviewed before use.

## Scale and operational checks
Do not claim support for 10,000 simultaneous users without a measured load test. Total registered users and simultaneous requests are different capacity questions.

- Database: use the supported Supabase transaction pooler, budget connections across all Vercel instances and check query latency/connection saturation. A ten-connection pool per process is not a global ten-connection limit.
- Public content: cache catalogues, problem statements and static images. Keep personalised records and credentials private/no-store. Do not cache auth or private exports publicly.
- Files: keep slides and attachments private. Move large frequently downloaded files to private object storage with short-lived authorised download URLs rather than repeatedly transferring database blobs.
- Background work: batch certificate emails with provider limits and idempotency; monitor failed recipients and retry only pending mail. Do not issue awards based on a payment redirect or client input.
- Payments: retain server-side signature verification and separate payment acceptance from payout. Never mark a payment successful from a browser query string.
- Monitoring: track auth failures, server error rate, p95 page/API latency, DB pool wait time and certificate delivery failures without logging tokens, contact lists or private documents.
- Hosting: confirm Supabase quota headroom before promotion. The last observed dashboard warned of quota restrictions from 12 January 2027; this needs account-owner review. AI quota failures also need provider billing/quota resolution; a labelled fallback is not real AI scoring.

## Safe capacity rehearsal
Use a separate database and synthetic accounts. Run the complete project journey once, then ramp read traffic in small steps (for example 5, 20 and 50 concurrent users) and record p95 latency, errors and DB connections. Stop on growing error rates or pool saturation. Test writes, uploads and provider-limited actions separately; do not load-test live email or payment providers or create public QA registrations.

## Scope of this implementation
Connected existing EdThon records to profile downloads, added explicit LinkedIn caption sharing and closed student-upload verification spoofing. No production role changes, public posts, real payments, result decisions or new participant records are part of these changes. Whole-platform browser verification, paid-provider capacity and native iOS/Android testing must be recorded separately, not inferred from unit tests.

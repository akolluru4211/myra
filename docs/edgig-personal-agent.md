# EdGig and Myra personal workspace

This change restores the earlier, unmerged freelance implementation without importing its unfinished learning platform. It uses the current cream/forest/mint theme and existing verified EdWorld authentication. No new passwords, administrator roles, payment keys or public DNS records are created by selecting a workspace.

## Student and freelancer journeys

- Login and signup offer Student and Freelancer. After verified sign-in, `/workspace` saves the choice for that account. Returning users resume their saved workspace. Existing administrator and employee roles retain their normal default portals.
- Students keep their learning, project and career tools, with EdGig in desktop navigation and the mobile menu.
- Freelancers use `/freelance`, a separate navigation shell. They can post a requirement, search approved requirements, apply, manage assignments and apply to mentor. Switching to student tools is explicit and preserves the same account.
- Clients save a profile and submit a brief, budget, deadline, deliverables, revision limit and optional private attachment. Administrators review the request, publish only a safe listing summary, and assign an eligible applicant. There is no open bidding or automatic assignment.
- Freelance workers must attest to being 18 or older and accept conduct terms. A known underage account cannot override its age band by checking the adult box. Tutoring and educational feedback are allowed; completing graded work for someone else is prohibited.
- Delivery, revisions, comments, disputes, completed-project reviews and separate payment/payout states use the existing freelance workflow. A payout reference records an externally completed payout; it does not transfer funds.
- `/myra` stores private, account-owned tasks with due dates, completion and archive actions. Myra guides link to learning, projects, career tools and EdGig. The AI drawer optionally uses the student's role, latest course progress and up to three open task titles only after opt-in. It does not autonomously apply for jobs, send messages or spend money.

## Database setup

Use a separate Supabase test project first. Inspect its migration history and existing tables before applying these files. Do not rerun historical migrations against already-created tables or run the whole repository's migration history blindly.

1. `20261217000002_freelance.sql` — base freelance tables and private storage bucket.
2. `20261217000005_payment_refunds.sql` — verified refund event records.
3. `20261219000002_freelance_guidance.sql` — request drafts, packages and scope changes.
4. `20261228000001_workspace_and_personal_agent.sql` — independent freelance fields/audit, retry keys, workspace preferences and private personal tasks.

Tables deny direct browser access. Server handlers verify the current account and enforce ownership or participant access. Private uploads accept validated PDF/PNG/JPEG files up to 5 MB and downloads require authorization. Configure upload malware scanning and retention before a public launch.

Freelance administration requires BOTH an existing server-managed admin role and a row in `freelance_admins`. A database operator must verify the administrator's Auth UUID before adding that row. No account chooser grants this permission.

## Configuration

Reuse EdWorld's Supabase URL/public key, verified auth callback, server database connection and server-only Supabase service key. Never expose database credentials, the service key or payment secrets through `NEXT_PUBLIC_*` variables.

Freelance checkout uses `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `FREELANCE_RAZORPAY_MODE` (`test` initially). The existing `/api/billing/webhook`, signed using `RAZORPAY_WEBHOOK_SECRET`, routes known EdGig orders to their own payment handler before subscription processing. Enable `payment.captured`, `order.paid` and `refund.processed` there. An optional separate `/api/freelance/webhook` requires its own `FREELANCE_RAZORPAY_WEBHOOK_SECRET`; do not configure a second webhook unnecessarily. Handlers verify signatures and fetch the provider payment before marking an order paid. Test payments are disabled in production; live activation requires matching live keys. No wallet or escrow is implemented. Clients see their project price, snapshotted platform fee and total before checkout; freelancers receive the project price, and payout recording remains separate from client payment.

Existing Myra provider variables are reused. AI generation still depends on a funded/available configured provider. Provider failure remains clearly labeled and offers the local study guide; a guide is not represented as an AI-generated answer.

## Domain and release

`/freelance` works on the main origin. The middleware is prepared to redirect the root of `freelance.edworld.co.in` to the canonical main-origin workspace so it can use the existing main-origin login; cookies are not assumed to be shared across hosts. When explicitly approved, add the subdomain to the existing Vercel project and use the DNS values Vercel provides. No live DNS or production deployment is part of this implementation step.

Review editable privacy, terms, cancellation, refund and acceptable-use pages with the business before launching payments. Validate real signup/confirmation/recovery, private storage, checkout and webhook delivery against the test project before production.

## Verification

- `npm test` — existing regression, authentication/security and UI contracts, plus Myra guide/privacy behavior.
- `npm run test:freelance` — isolated PostgreSQL migration/lifecycle tests with stubbed Auth, Storage and Razorpay. Covers private listing projection, owner/participant denial, minors, request/task retry safety, admin review/assignment, captured-payment verification, revisions, delivery, download, completion, reviews, payouts/refund replay, workspace preference isolation and task ownership.
- `npm run lint`, `npx tsc --noEmit`, `npx next build`.
- Local browser checks use the real UI components with clearly labeled, local-only sample API responses at phone, tablet and desktop widths. They verify forms/search, request status, task creation/completion, text contrast and overflow. These are not a claim of live signup, mail delivery, bank settlement or production end-to-end verification.

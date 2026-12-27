# EdThon live verification — 27 December 2026

Target: edthon.edworld.co.in; organizer review used the existing authenticated www.edworld.co.in session. No auth bypass, role change, direct insertion of workflow state or alteration of real registrations.

## Authentication correction

Supabase lacked the exact EdThon OAuth callback. Added https://edthon.edworld.co.in/auth/callback to the existing allowlist. Fresh Google sign-in then returned to EdThon. Reloads retained the student session without Retry.

## Fresh, labeled QA journey

Preserved the old finalized December 22 QA entry. Created a fresh solo entry on an existing college student account: QA Career Passport verification 20261227, entry ac1a84a4-e4cf-45c9-b923-0daa4ee42bcf, PS17.

- Registered normally; 1/1 member verified.
- Uploaded a three-page PDF labeled QA fixture, not a competition solution.
- Existing authenticated admin outside this new team approved slides.
- Student submitted the existing Myra repository through the unlocked form.
- Student saved and confirmed contribution revision 1, describing assisted QA rather than claiming an original PS17 solution.
- Assigned the existing outside-team admin as reviewer; admin already had submission access.
- Saved an individual review draft. Student still saw no unpublished feedback.
- Submitted review and separately published student-facing feedback. Student saw strengths, improvement, next step and evidence. Internal privacy-test sentinel remained hidden.
- Saved truthful portfolio summary, resume bullet and next step.
- Finalized only the new QA project as not selected/participation. Resend accepted 1/1 certificate emails. Actual college inbox receipt remains unobserved.
- Issued Career Passport version 1. Repeating issuance retained the same version and issue.
- Student downloaded PDF. Text extraction and rendered preview verified readable contribution, published feedback and career notes, with no contact email or internal test note.

Issue ID: 975996d1-c89d-4fe8-a912-fec4a9536cec. This fixture is not a winner or completed PS17 prototype. No accounts or registrations were deleted.

## Sharing regression

Generating a share link exposed a firewall false positive: its random hexadecimal key matched the generic base64 prompt-smuggling detector. Reference f9a1bc8a-5f5d-453f-aadc-1787c70b33a4.

The fix masks only one valid 64-character lowercase hex share field, on GET requests to /ed-thon/career or /api/edthon/career, during content inspection. Other fields, duplicate values, unrelated routes, auth, ownership, active-link and revocation checks remain enforced. Regression checks cover valid links, extra injection, duplicate tokens, malformed content and unrelated routes.

Live sharing and revocation require rechecking after deployment. This report does not claim all site features or every team scenario passed this session.

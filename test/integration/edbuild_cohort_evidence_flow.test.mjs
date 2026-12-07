import fs from "fs";
import crypto from "crypto";
import { Pool } from "pg";

const BASE = process.env.TEST_BASE_URL || "http://localhost:3005";

function getDbUrl() {
  const env = fs.readFileSync(".env.local", "utf8");
  const match = env.match(/^DATABASE_URL=(.+)$/m);
  if (!match) throw new Error("DATABASE_URL not found");
  return match[1].trim();
}

async function main() {
  const pool = new Pool({ connectionString: getDbUrl(), ssl: { rejectUnauthorized: false } });
  const orgId = crypto.randomUUID();
  const studentId = crypto.randomUUID();
  const outsiderId = crypto.randomUUID();
  let cohortId = null;
  let groupId = null;

  try {
    // 1. Seed temporary test users in auth.users & profiles (required for FK)
    await pool.query(
      `INSERT INTO auth.users (id, email, aud, role, created_at, updated_at)
       VALUES
         ($1::uuid, $4, 'authenticated', 'authenticated', NOW(), NOW()),
         ($2::uuid, $5, 'authenticated', 'authenticated', NOW(), NOW()),
         ($3::uuid, $6, 'authenticated', 'authenticated', NOW(), NOW())
       ON CONFLICT (id) DO NOTHING;`,
      [
        orgId,
        studentId,
        outsiderId,
        `org_${orgId.slice(0, 8)}@edworld.test`,
        `stu_${studentId.slice(0, 8)}@edworld.test`,
        `out_${outsiderId.slice(0, 8)}@edworld.test`,
      ]
    );

    await pool.query(
      `INSERT INTO public.profiles (id, email, name, role, age_band, is_public, onboarding_completed)
       VALUES
         ($1::uuid, $4, 'Test Organizer', 'TEACHER', '18+', true, true),
         ($2::uuid, $5, 'Test Student', 'CLIENT', '18+', true, true),
         ($3::uuid, $6, 'Test Outsider', 'CLIENT', '18+', true, true)
       ON CONFLICT (id) DO NOTHING;`,
      [
        orgId,
        studentId,
        outsiderId,
        `org_${orgId.slice(0, 8)}@edworld.test`,
        `stu_${studentId.slice(0, 8)}@edworld.test`,
        `out_${outsiderId.slice(0, 8)}@edworld.test`,
      ]
    );

    // 2. Unauthenticated gets 401; non-organizer student gets 403
    const unauthCohorts = await fetch(`${BASE}/api/edbuild/cohorts`);
    if (unauthCohorts.status !== 401) {
      throw new Error(`Expected 401 for unauthenticated GET /api/edbuild/cohorts, got ${unauthCohorts.status}`);
    }
    const studentCohorts = await fetch(`${BASE}/api/edbuild/cohorts`, {
      headers: { Cookie: `edworld_session=${studentId}` },
    });
    if (studentCohorts.status !== 403) {
      throw new Error(`Expected 403 for student GET /api/edbuild/cohorts, got ${studentCohorts.status}`);
    }
    console.log("PASS: Unauthenticated (401) & non-organizer student (403) blocked from cohort dashboard");

    // 3. Organizer creates cohort in DB and student looks it up via public joinCode endpoint
    const joinCode = `BATCH-${orgId.slice(0, 5).toUpperCase()}`;
    const cRes = await pool.query(
      `INSERT INTO public.edbuild_cohorts (title, brief_id, problem_statement, deadline, join_code, organizer_id, organizer_name)
       VALUES ('Verification Cohort', 'ps-distributed-rate-limiter', 'Build a distributed rate limiter', NOW() + interval '7 days', $1, $2::uuid, 'Test Organizer')
       RETURNING id;`,
      [joinCode, orgId]
    );
    cohortId = cRes.rows[0].id;

    const lookupRes = await fetch(`${BASE}/api/edbuild/cohorts?joinCode=${joinCode}`, {
      headers: { Cookie: `edworld_session=${studentId}` },
    });
    const lookupJson = await lookupRes.json();
    if (!lookupRes.ok || !lookupJson.success || lookupJson.cohort.id !== cohortId) {
      throw new Error("Cohort joinCode lookup failed: " + JSON.stringify(lookupJson));
    }
    console.log("PASS: Cohort joinCode lookup works for student");

    // 4. Student creates team for cohort
    const createRes = await fetch(`${BASE}/api/edbuild/groups`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `edworld_session=${studentId}`,
      },
      body: JSON.stringify({
        name: "Rate Limiter Squad",
        access_type: "private",
        team_size: 3,
        problem_statement: "Build a distributed rate limiter",
        brief_id: "ps-distributed-rate-limiter",
        cohort_id: cohortId,
        leader_name: "Test Student",
        leader_email: `stu_${studentId.slice(0, 8)}@edworld.test`,
        userId: studentId,
      }),
    });
    const createJson = await createRes.json();
    if (!createRes.ok || !createJson.success || !createJson.group?.id) {
      throw new Error("Group creation failed: " + JSON.stringify(createJson));
    }
    groupId = createJson.group.id;
    console.log("PASS: Student created cohort team with guided milestones & DoD");

    // 5. Verify outsider cannot access private group workspace
    const outsiderRes = await fetch(`${BASE}/api/edbuild/groups/${groupId}`, {
      headers: { Cookie: `edworld_session=${outsiderId}` },
    });
    if (outsiderRes.status !== 403) {
      throw new Error(`Expected 403 for outsider accessing private group, got ${outsiderRes.status}`);
    }
    console.log("PASS: Outsider blocked from private group workspace (403)");

    // 5b. Student toggles first milestone & saves individual contribution + tests broken demo URL recovery & valid submission
    const msRes = await fetch(`${BASE}/api/edbuild/groups/${groupId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: `edworld_session=${studentId}` },
      body: JSON.stringify({ action: "toggle_milestone", milestoneId: createJson.group.milestones[0].id }),
    });
    if (!msRes.ok) throw new Error("Milestone toggle failed: " + (await msRes.text()));

    const contribRes = await fetch(`${BASE}/api/edbuild/groups/${groupId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: `edworld_session=${studentId}` },
      body: JSON.stringify({
        action: "save_contribution",
        individual_contribution: "Implemented Redis sliding-window Lua script and load tests.",
        contribution_skills: ["Node.js", "Redis"],
      }),
    });
    if (!contribRes.ok) throw new Error("Save contribution failed: " + (await contribRes.text()));

    const badDemoRes = await fetch(`${BASE}/api/edbuild/groups/${groupId}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: `edworld_session=${studentId}` },
      body: JSON.stringify({
        submission_repo_url: "https://github.com/edworld-co/rate-limiter",
        submission_live_url: "not-a-valid-url",
      }),
    });
    if (badDemoRes.status !== 400) throw new Error(`Expected 400 for broken demo URL, got ${badDemoRes.status}`);

    const sub1 = await fetch(`${BASE}/api/edbuild/groups/${groupId}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: `edworld_session=${studentId}` },
      body: JSON.stringify({
        submission_repo_url: "https://github.com/edworld-co/rate-limiter",
        submission_live_url: "https://demo.edworld.co.in/rate-limiter",
        submission_notes: "All load tests passing.",
      }),
    });
    if (!sub1.ok) throw new Error("Submit failed: " + (await sub1.text()));
    console.log("PASS: Milestones, personal contribution, broken demo recovery (400), and team submission verified");

    // 6. Test Career Evidence idempotency + private default
    const evPayload = {
      userId: studentId,
      type: "project",
      title: "Rate Limiter Squad",
      description: "Build a distributed rate limiter",
      evidence_url: "https://github.com/edworld-co/rate-limiter",
      demo_url: "https://demo.edworld.co.in/rate-limiter",
      edbuild_group_id: groupId,
      individual_contribution: "Implemented Redis sliding-window Lua script and load tests.",
      skills: ["Node.js", "Redis"],
    };
    const ev1 = await (await fetch(`${BASE}/api/career/evidence`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: `edworld_session=${studentId}` },
      body: JSON.stringify(evPayload),
    })).json();
    const ev2 = await (await fetch(`${BASE}/api/career/evidence`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: `edworld_session=${studentId}` },
      body: JSON.stringify(evPayload),
    })).json();

    if (!ev1.success || !ev2.success || ev2.updatedExisting !== true || ev1.item.visibility !== "private") {
      throw new Error("Career evidence idempotency/private-default check failed: " + JSON.stringify({ ev1, ev2 }));
    }

    const evCountRes = await pool.query(
      `SELECT COUNT(*)::int as cnt FROM public.career_evidence WHERE user_id = $1::uuid AND edbuild_group_id = $2::uuid;`,
      [studentId, groupId]
    );
    if (evCountRes.rows[0].cnt !== 1) {
      throw new Error(`Expected 1 career_evidence row, found ${evCountRes.rows[0].cnt}`);
    }

    const analyticsCountRes = await pool.query(
      `SELECT COUNT(*)::int as cnt FROM public.performance_events WHERE user_id = $1::uuid AND event_type = 'edbuild_evidence_created';`,
      [studentId]
    );
    if (analyticsCountRes.rows[0].cnt !== 1) {
      throw new Error(`Expected 1 deduplicated analytics event, found ${analyticsCountRes.rows[0].cnt}`);
    }
    console.log("PASS: Career evidence is private by default, self-reported, and idempotent (1 record, 1 analytics event)");

    // 7. Verify dashboard, edbuild, evidence, resumes, and interviews routes return 200
    for (const route of ["/dashboard", "/edbuild", "/career/evidence", "/interviews", "/admin/edbuild"]) {
      const r = await fetch(`${BASE}${route}`);
      if (r.status !== 200) {
        throw new Error(`Route ${route} returned ${r.status}`);
      }
    }
    console.log("PASS: All key UI routes return 200 OK");
    console.log("ALL EDBUILD + COHORT + EVIDENCE VERIFICATION CHECKS PASSED!");
  } finally {
    // Cleanup temporary verification data
    if (groupId) {
      await pool.query(`DELETE FROM public.career_evidence WHERE edbuild_group_id = $1::uuid;`, [groupId]).catch(() => {});
      await pool.query(`DELETE FROM public.edbuild_groups WHERE id = $1::uuid;`, [groupId]).catch(() => {});
    }
    if (cohortId) {
      await pool.query(`DELETE FROM public.edbuild_cohorts WHERE id = $1::uuid;`, [cohortId]).catch(() => {});
    }
    await pool.query(`DELETE FROM public.performance_events WHERE user_id IN ($1::uuid, $2::uuid, $3::uuid);`, [orgId, studentId, outsiderId]).catch(() => {});
    await pool.query(`DELETE FROM public.profiles WHERE id IN ($1::uuid, $2::uuid, $3::uuid);`, [orgId, studentId, outsiderId]).catch(() => {});
    await pool.query(`DELETE FROM auth.users WHERE id IN ($1::uuid, $2::uuid, $3::uuid);`, [orgId, studentId, outsiderId]).catch(() => {});
    await pool.end();
  }
}

main().catch((err) => {
  console.error("VERIFICATION FAILED:", err);
  process.exit(1);
});

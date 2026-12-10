import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3011";
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function apiFetch(url, opts = {}) {
  return fetch(url, {
    ...opts,
    headers: {
      "User-Agent": BROWSER_UA,
      ...(opts.headers || {}),
    },
  });
}

function loadEnvVar(name) {
  if (process.env[name]) return process.env[name];
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return null;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const m = line.match(new RegExp(`^${name}=(.+)$`));
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  }
  return null;
}

function extractCookieValue(setCookieHeaders, cookieName) {
  for (const header of setCookieHeaders) {
    const match = header.match(new RegExp(`(?:^|,)\\s*${cookieName}=([^;]+)`));
    if (match) return match[1];
  }
  return null;
}

async function createTestUser(pool, tag) {
  const ts = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const email = `collab_${tag.toLowerCase()}_${ts}@edworld.test`;
  const password = "TestPassword123!";
  const otp = "719283";
  const salt = loadEnvVar("OTP_SALT") || "edworld-secure-otp-salt-2026";
  const hashedOtp = crypto.createHmac("sha256", salt).update(`${email}:${otp}`).digest("hex");
  const nowMs = Date.now();

  await pool.query(`DELETE FROM public.auth_otp_codes WHERE identifier = $1`, [email]);
  await pool.query(
    `INSERT INTO public.auth_otp_codes (identifier, purpose, hashed_otp, expires_at, resend_available_at, attempts, max_attempts, used, created_at)
     VALUES ($1, 'signup', $2, $3, $4, 0, 5, false, $4)`,
    [email, hashedOtp, nowMs + 600_000, nowMs]
  );

  const signupRes = await apiFetch(`${BASE_URL}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: `Collab ${tag}`,
      email,
      password,
      otp,
      dob: "2001-05-10",
      careerStage: "UNDERGRAD",
      username: `collab_${tag.toLowerCase()}_${ts}`.slice(0, 28),
    }),
  });
  const signupData = await signupRes.json();
  assert.equal(signupRes.status, 200, `Signup failed for ${tag}: ${JSON.stringify(signupData)}`);
  const setCookies = signupRes.headers.getSetCookie
    ? signupRes.headers.getSetCookie()
    : [signupRes.headers.get("set-cookie") || ""];
  const cookie = extractCookieValue(setCookies, "edworld_session");
  assert.ok(cookie, `Missing edworld_session cookie for ${tag}`);
  return {
    userId: signupData.user.id,
    email,
    cookieHeader: `edworld_session=${cookie}`,
  };
}

async function main() {
  const dbUrl = loadEnvVar("DATABASE_URL");
  assert.ok(dbUrl, "DATABASE_URL is required");
  const pool = new pg.Pool({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });

  const createdUsers = [];
  const createdProjectIds = [];
  const createdSquadIds = [];

  try {
    console.log("[EdBuild/EdSquad Test] Creating 3 isolated test accounts...");
    const owner = await createTestUser(pool, "Owner");
    const applicantA = await createTestUser(pool, "AppA");
    const applicantB = await createTestUser(pool, "AppB");
    createdUsers.push(owner, applicantA, applicantB);

    // 1. Unauthenticated 401 checks
    for (const pathUrl of [
      "/api/edbuild/projects",
      "/api/edsquad/squads",
      "/api/notifications",
      "/api/admin/collab-metrics",
    ]) {
      const r = await apiFetch(`${BASE_URL}${pathUrl}`);
      assert.equal(r.status, 401, `Expected 401 on unauth ${pathUrl}, got ${r.status}`);
    }
    console.log("[PASS] Unauthenticated 401 checks");

    // 2. Owner creates public EdBuild project + task + milestone + feedback
    const createProjRes = await apiFetch(`${BASE_URL}/api/edbuild/projects`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: owner.cookieHeader },
      body: JSON.stringify({
        name: "AI Campus Navigator",
        shortDescription: "Real-time accessibility routing for students",
        problemStatement: "Students struggle to find step-free routes",
        proposedSolution: "Crowdsourced graph routing with live alerts",
        category: "AI & ML",
        requiredSkills: ["TypeScript", "Postgres"],
        techStack: ["Next.js", "PostgreSQL"],
        stage: "Development",
        teamSize: 4,
        visibility: "public",
      }),
    });
    const createProjJson = await createProjRes.json();
    assert.equal(createProjRes.status, 201, `Create project failed: ${JSON.stringify(createProjJson)}`);
    const publicProjectId = createProjJson.project.id;
    createdProjectIds.push(publicProjectId);

    // Create task & mark completed
    const taskRes = await apiFetch(`${BASE_URL}/api/edbuild/projects/${publicProjectId}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: owner.cookieHeader },
      body: JSON.stringify({ title: "Build routing API", priority: "high", status: "todo" }),
    });
    const taskJson = await taskRes.json();
    assert.equal(taskRes.status, 201);
    const taskId = taskJson.task.id;

    const patchTaskRes = await apiFetch(`${BASE_URL}/api/edbuild/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: owner.cookieHeader },
      body: JSON.stringify({ status: "completed", comment: "API shipped" }),
    });
    assert.equal(patchTaskRes.status, 200);

    // Create milestone & toggle completed
    const msRes = await apiFetch(`${BASE_URL}/api/edbuild/projects/${publicProjectId}/milestones`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: owner.cookieHeader },
      body: JSON.stringify({ title: "Alpha Release" }),
    });
    const msJson = await msRes.json();
    assert.equal(msRes.status, 201);
    const patchMsRes = await apiFetch(`${BASE_URL}/api/edbuild/projects/${publicProjectId}/milestones`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: owner.cookieHeader },
      body: JSON.stringify({ milestoneId: msJson.milestone.id, completed: true }),
    });
    assert.equal(patchMsRes.status, 200);

    // Verify persistence & progress recomputation
    const getProjRes = await apiFetch(`${BASE_URL}/api/edbuild/projects/${publicProjectId}`, {
      headers: { Cookie: owner.cookieHeader },
    });
    const getProjJson = await getProjRes.json();
    assert.equal(getProjRes.status, 200);
    assert.equal(getProjJson.project.progress_pct, 100);
    assert.equal(getProjJson.tasks.length, 1);
    assert.equal(getProjJson.milestones.length, 1);
    console.log("[PASS] EdBuild project, Kanban task, milestone & progress persistence");

    // 3. Private project RBAC 403
    const privRes = await apiFetch(`${BASE_URL}/api/edbuild/projects`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: owner.cookieHeader },
      body: JSON.stringify({
        name: "Stealth Startup",
        shortDescription: "Private research",
        category: "Startup Idea",
        visibility: "private",
      }),
    });
    const privJson = await privRes.json();
    assert.equal(privRes.status, 201);
    const privId = privJson.project.id;
    createdProjectIds.push(privId);

    const rbacRes = await apiFetch(`${BASE_URL}/api/edbuild/projects/${privId}`, {
      headers: { Cookie: applicantA.cookieHeader },
    });
    assert.equal(rbacRes.status, 403, `Expected 403 on private project, got ${rbacRes.status}`);
    console.log("[PASS] Private project RBAC 403 enforcement");

    // 4. Feedback & Save toggle
    const fbRes = await apiFetch(`${BASE_URL}/api/edbuild/projects/${publicProjectId}/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: applicantA.cookieHeader },
      body: JSON.stringify({ category: "Product Idea", content: "Consider offline map caching." }),
    });
    const fbJson = await fbRes.json();
    assert.equal(fbRes.status, 201);
    const resolveFbRes = await apiFetch(`${BASE_URL}/api/edbuild/projects/${publicProjectId}/feedback`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: owner.cookieHeader },
      body: JSON.stringify({ feedbackId: fbJson.feedback.id, isHelpful: true, status: "resolved" }),
    });
    assert.equal(resolveFbRes.status, 200);

    const saveRes = await apiFetch(`${BASE_URL}/api/edbuild/projects/${publicProjectId}/save`, {
      method: "POST",
      headers: { Cookie: applicantA.cookieHeader },
    });
    assert.equal(saveRes.status, 200);
    console.log("[PASS] Typed feedback, resolve, and save toggle");

    // 5. Owner creates EdSquad with maxTeamSize = 2 linked to publicProjectId
    const sqRes = await apiFetch(`${BASE_URL}/api/edsquad/squads`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: owner.cookieHeader },
      body: JSON.stringify({
        name: "Navigator Core Squad",
        description: "Building AI Campus Navigator",
        purpose: "Startup",
        requiredSkills: ["TypeScript", "Postgres"],
        availableRoles: ["Backend Engineer"],
        maxTeamSize: 2,
        collaborationMode: "Remote",
        visibility: "public",
        linkedProjectId: publicProjectId,
      }),
    });
    const sqJson = await sqRes.json();
    assert.equal(sqRes.status, 201, `Create squad failed: ${JSON.stringify(sqJson)}`);
    const squadId = sqJson.squad.id;
    createdSquadIds.push(squadId);

    // 6. Applicant A applies + duplicate pending guard 409
    const appA1 = await apiFetch(`${BASE_URL}/api/edsquad/squads/${squadId}/applications`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: applicantA.cookieHeader },
      body: JSON.stringify({ roleTitle: "Backend Engineer", intro: "I love Postgres" }),
    });
    const appA1Json = await appA1.json();
    assert.equal(appA1.status, 201);

    const appADup = await apiFetch(`${BASE_URL}/api/edsquad/squads/${squadId}/applications`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: applicantA.cookieHeader },
      body: JSON.stringify({ roleTitle: "Backend Engineer", intro: "Duplicate" }),
    });
    assert.equal(appADup.status, 409, "Expected 409 on duplicate pending application");

    // 7. Applicant B applies
    const appB1 = await apiFetch(`${BASE_URL}/api/edsquad/squads/${squadId}/applications`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: applicantB.cookieHeader },
      body: JSON.stringify({ roleTitle: "Backend Engineer", intro: "I ship fast" }),
    });
    const appB1Json = await appB1.json();
    assert.equal(appB1.status, 201);
    console.log("[PASS] Squad creation, duplicate pending 409 guard");

    // 8. Concurrent acceptance respecting max_team_size = 2 (1 slot left)
    const [accA, accB] = await Promise.all([
      apiFetch(`${BASE_URL}/api/edsquad/applications/${appA1Json.application.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: owner.cookieHeader },
        body: JSON.stringify({ status: "accepted" }),
      }),
      apiFetch(`${BASE_URL}/api/edsquad/applications/${appB1Json.application.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: owner.cookieHeader },
        body: JSON.stringify({ status: "accepted" }),
      }),
    ]);
    const statuses = [accA.status, accB.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409], `Expected [200, 409] on concurrent accept, got ${JSON.stringify(statuses)}`);
    const winner = accA.status === 200 ? applicantA : applicantB;
    const loser = accA.status === 200 ? applicantB : applicantA;
    console.log("[PASS] Concurrent application acceptance capacity lock ([200, 409])");

    // 9. Verify winner received linked EdBuild project membership
    const winnerProjRes = await apiFetch(`${BASE_URL}/api/edbuild/projects/${publicProjectId}`, {
      headers: { Cookie: winner.cookieHeader },
    });
    const winnerProjJson = await winnerProjRes.json();
    assert.equal(winnerProjRes.status, 200);
    assert.ok(
      winnerProjJson.members.some((m) => m.user_id === winner.userId),
      "Winner should automatically be a member of linked EdBuild project"
    );
    console.log("[PASS] Linked EdBuild project auto-membership sync");

    // 10. Invitations & notifications
    const sq2Res = await apiFetch(`${BASE_URL}/api/edsquad/squads`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: owner.cookieHeader },
      body: JSON.stringify({
        name: "Hackathon Backup Squad",
        description: "Open for invites",
        purpose: "Hackathon",
        maxTeamSize: 3,
      }),
    });
    const sq2Json = await sq2Res.json();
    assert.equal(sq2Res.status, 201);
    createdSquadIds.push(sq2Json.squad.id);

    const invRes = await apiFetch(`${BASE_URL}/api/edsquad/squads/${sq2Json.squad.id}/invitations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: owner.cookieHeader },
      body: JSON.stringify({ inviteeId: loser.userId, roleTitle: "Frontend", message: "Join us!" }),
    });
    const invJson = await invRes.json();
    assert.equal(invRes.status, 201);

    const acceptInvRes = await apiFetch(`${BASE_URL}/api/edsquad/invitations/${invJson.invitation.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: loser.cookieHeader },
      body: JSON.stringify({ status: "accepted" }),
    });
    assert.equal(acceptInvRes.status, 200);

    const notifRes = await apiFetch(`${BASE_URL}/api/notifications`, {
      headers: { Cookie: loser.cookieHeader },
    });
    const notifJson = await notifRes.json();
    assert.equal(notifRes.status, 200);
    assert.ok(notifJson.notifications.length >= 1, "Expected notification for invited user");
    console.log("[PASS] Squad invitation acceptance & persistent notifications");

    // 11. Admin metrics RBAC (403 student -> 200 admin)
    const studentMetrics = await apiFetch(`${BASE_URL}/api/admin/collab-metrics`, {
      headers: { Cookie: applicantA.cookieHeader },
    });
    assert.equal(studentMetrics.status, 403, "Expected 403 for student on admin metrics");

    await pool.query(`UPDATE public.profiles SET role = 'ADMIN' WHERE id = $1`, [owner.userId]);
    const adminMetrics = await apiFetch(`${BASE_URL}/api/admin/collab-metrics`, {
      headers: { Cookie: owner.cookieHeader },
    });
    const adminMetricsJson = await adminMetrics.json();
    assert.equal(adminMetrics.status, 200);
    assert.ok(adminMetricsJson.metrics.total_projects >= 2);
    assert.ok(adminMetricsJson.metrics.total_squads >= 2);
    console.log("[PASS] Admin collab metrics RBAC (403 student / 200 admin)");

    console.log("ALL EDBUILD & EDSQUAD UPGRADE INTEGRATION TESTS PASSED!");
  } finally {
    // Cleanup isolated test records
    try {
      for (const sid of createdSquadIds) {
        await pool.query(`DELETE FROM public.squads WHERE id = $1`, [sid]);
      }
      for (const pid of createdProjectIds) {
        await pool.query(`DELETE FROM public.edbuild_projects WHERE id = $1`, [pid]);
      }
      for (const u of createdUsers) {
        await pool.query(`DELETE FROM public.user_notifications WHERE user_id = $1`, [u.userId]);
        await pool.query(`DELETE FROM public.auth_otp_codes WHERE identifier = $1`, [u.email]);
        await pool.query(`DELETE FROM public.users WHERE id = $1`, [u.userId]);
      }
    } catch (cleanupErr) {
      console.error("Cleanup warning:", cleanupErr);
    } finally {
      await pool.end();
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

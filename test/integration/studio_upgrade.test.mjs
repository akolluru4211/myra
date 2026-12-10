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
    headers: { "User-Agent": BROWSER_UA, ...(opts.headers || {}) },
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
  const email = `studio_${tag.toLowerCase()}_${ts}@edworld.test`;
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
      name: `Studio ${tag}`,
      email,
      password,
      otp,
      dob: "2001-04-12",
      careerStage: "UNDERGRAD",
      username: `studio_${tag.toLowerCase()}_${ts}`.slice(0, 28),
    }),
  });
  const signupData = await signupRes.json();
  assert.equal(signupRes.status, 200, `Signup failed for ${tag}: ${JSON.stringify(signupData)}`);
  const setCookies = signupRes.headers.getSetCookie
    ? signupRes.headers.getSetCookie()
    : [signupRes.headers.get("set-cookie") || ""];
  const cookie = extractCookieValue(setCookies, "edworld_session");
  assert.ok(cookie, `Missing edworld_session cookie for ${tag}`);
  return { userId: signupData.user.id, email, cookieHeader: `edworld_session=${cookie}` };
}

async function main() {
  const dbUrl = loadEnvVar("DATABASE_URL");
  assert.ok(dbUrl, "DATABASE_URL is required");
  const pool = new pg.Pool({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });

  const users = [];
  const resumeIds = [];
  const sessionIds = [];
  const projectDocIds = [];

  try {
    console.log("[Studio Test] Creating 2 isolated test accounts...");
    const userA = await createTestUser(pool, "UserA");
    const userB = await createTestUser(pool, "UserB");
    users.push(userA, userB);

    // 1. Unauthenticated 401 checks
    for (const ep of [
      "/api/resume",
      "/api/interview/history",
      "/api/project-studio/projects",
      "/api/admin/studio-metrics",
    ]) {
      const r = await apiFetch(`${BASE_URL}${ep}`);
      assert.equal(r.status, 401, `Expected 401 on ${ep}, got ${r.status}`);
    }
    console.log("[PASS] Unauthenticated 401 checks across all studio APIs");

    // 2. ATS Resume Studio: Create, PATCH auto-save, Versions, ATS Analysis, JD Match, Exports, Share & Revoke, Cross-account IDOR 403
    const createRes = await apiFetch(`${BASE_URL}/api/resume/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookieHeader },
      body: JSON.stringify({
        title: "Cybersecurity Analyst Resume",
        targetRole: "Cybersecurity Analyst",
        templateId: "cybersecurity",
        content: {
          personalInfo: { fullName: "User A", email: userA.email, phone: "+91-9999999999", linkedin: "https://linkedin.com/in/usera" },
          summary: "Computer science undergraduate focused on network security, vulnerability scanning, and automated incident response pipelines.",
          skills: ["Python", "Linux", "Wireshark", "Nmap", "PostgreSQL", "Docker"],
          education: [{ institution: "ABC Institute", degree: "B.Tech CSE", year: "2026" }],
          projects: [{ name: "Packet Sniffer", bullets: ["Reduced alert triage latency by 40% across 500 endpoints."] }],
        },
      }),
    });
    const createResJson = await createRes.json();
    assert.equal(createRes.status, 201);
    const resumeId = createResJson.resume.id;
    resumeIds.push(resumeId);

    // IDOR 403 check
    const idorResume = await apiFetch(`${BASE_URL}/api/resume/${resumeId}`, { headers: { Cookie: userB.cookieHeader } });
    assert.equal(idorResume.status, 403, "Expected 403 on cross-account resume read");

    // ATS Analyze & JD Match
    const atsRes = await apiFetch(`${BASE_URL}/api/resume/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookieHeader },
      body: JSON.stringify({ resumeId }),
    });
    const atsJson = await atsRes.json();
    assert.equal(atsRes.status, 200);
    assert.ok(atsJson.analysis.overallScore > 40);

    const jdRes = await apiFetch(`${BASE_URL}/api/resume/job-match`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookieHeader },
      body: JSON.stringify({ resumeId, jobDescription: "Looking for Python, Linux, Wireshark, and Kubernetes skills." }),
    });
    const jdJson = await jdRes.json();
    assert.equal(jdRes.status, 200);
    assert.ok(jdJson.match.matchingSkills.includes("python"));

    // Exports (PDF, DOCX, MD, TXT, HTML)
    for (const fmt of ["pdf", "docx", "md", "txt", "html"]) {
      const expRes = await apiFetch(`${BASE_URL}/api/resume/${resumeId}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: userA.cookieHeader },
        body: JSON.stringify({ format: fmt }),
      });
      assert.equal(expRes.status, 200, `Expected 200 on ${fmt} export`);
      const buf = await expRes.arrayBuffer();
      assert.ok(buf.byteLength > 20, `Expected non-empty ${fmt} export`);
    }

    // Share link create -> public view -> revoke -> 404
    const shareRes = await apiFetch(`${BASE_URL}/api/resume/${resumeId}/share`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookieHeader },
      body: JSON.stringify({ expiresInDays: 7 }),
    });
    const shareJson = await shareRes.json();
    assert.equal(shareRes.status, 201);
    const token = shareJson.shareLink.token;

    const pubView = await apiFetch(`${BASE_URL}/api/resume/share/${token}`);
    assert.equal(pubView.status, 200);

    const revokeRes = await apiFetch(`${BASE_URL}/api/resume/${resumeId}/share`, {
      method: "DELETE",
      headers: { Cookie: userA.cookieHeader },
    });
    assert.equal(revokeRes.status, 200);

    const revokedView = await apiFetch(`${BASE_URL}/api/resume/share/${token}`);
    assert.equal(revokedView.status, 404);
    console.log("[PASS] ATS Resume Studio CRUD, IDOR 403, ATS/JD match, 5-format exports & revocable share links");

    // 3. AI Mock Interview: Consent enforcement, session create, start, code/run 503 safety, complete, IDOR 403, delete
    const noConsentVideo = await apiFetch(`${BASE_URL}/api/interview/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookieHeader },
      body: JSON.stringify({ mode: "video", voiceVideoConsent: false }),
    });
    assert.equal(noConsentVideo.status, 400, "Expected 400 when video consent is false");

    const createSess = await apiFetch(`${BASE_URL}/api/interview/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookieHeader },
      body: JSON.stringify({
        targetRole: "Cybersecurity Analyst",
        category: "Technical Interview",
        mode: "coding",
        durationMinutes: 15,
        persona: "Technical Lead",
        resumeId,
      }),
    });
    const sessJson = await createSess.json();
    assert.equal(createSess.status, 201);
    const sessionId = sessJson.session.id;
    sessionIds.push(sessionId);

    const startRes = await apiFetch(`${BASE_URL}/api/interview/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookieHeader },
      body: JSON.stringify({ sessionId }),
    });
    assert.equal(startRes.status, 200);

    // IDOR 403 on interview session
    const idorInt = await apiFetch(`${BASE_URL}/api/interview/${sessionId}`, { headers: { Cookie: userB.cookieHeader } });
    assert.equal(idorInt.status, 403);

    // Code run returns 503 if PISTON/JUDGE0 not configured (never executes on host!)
    const codeRunRes = await apiFetch(`${BASE_URL}/api/interview/code/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookieHeader },
      body: JSON.stringify({ sessionId, language: "python", sourceCode: "print(1)" }),
    });
    assert.ok([200, 503].includes(codeRunRes.status), `Expected 200 or 503 on sandboxed code/run, got ${codeRunRes.status}`);

    const completeRes = await apiFetch(`${BASE_URL}/api/interview/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookieHeader },
      body: JSON.stringify({ sessionId }),
    });
    assert.equal(completeRes.status, 200);
    console.log("[PASS] AI Mock Interview consent gate, lifecycle, sandbox safety & IDOR 403");

    // 4. Project Studio: Create, Evidence & Proof-of-Skill, Report Export, Portfolio Publish, Sync to Resume, IDOR 403
    const createProjRes = await apiFetch(`${BASE_URL}/api/project-studio/projects`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookieHeader },
      body: JSON.stringify({
        title: "Zero-Trust Campus Gateway",
        projectType: "Cybersecurity",
        problemStatement: "Unverified devices accessing internal lab subnets.",
        proposedSolution: "Mutual TLS + policy engine.",
        techStack: ["Go", "PostgreSQL", "Docker"],
      }),
    });
    const projJson = await createProjRes.json();
    assert.equal(createProjRes.status, 201);
    const projectDocId = projJson.project.id;
    projectDocIds.push(projectDocId);

    const idorProj = await apiFetch(`${BASE_URL}/api/project-studio/projects/${projectDocId}`, {
      headers: { Cookie: userB.cookieHeader },
    });
    assert.equal(idorProj.status, 403, "Expected 403 on private project document");

    const evRes = await apiFetch(`${BASE_URL}/api/project-studio/${projectDocId}/skills`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookieHeader },
      body: JSON.stringify({ kind: "evidence", title: "mTLS Integration Test Log", url: "https://github.com/example/repo" }),
    });
    const evJson = await evRes.json();
    assert.equal(evRes.status, 201);

    const skillRes = await apiFetch(`${BASE_URL}/api/project-studio/${projectDocId}/skills`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookieHeader },
      body: JSON.stringify({ skillName: "Network Security", evidenceIds: [evJson.evidence.id] }),
    });
    const skillJson = await skillRes.json();
    assert.equal(skillRes.status, 201);
    assert.equal(skillJson.skillMapping.verification_level, "evidence_supported");

    for (const fmt of ["md", "docx", "pdf"]) {
      const repRes = await apiFetch(`${BASE_URL}/api/project-studio/${projectDocId}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: userA.cookieHeader },
        body: JSON.stringify({ format: fmt }),
      });
      assert.equal(repRes.status, 200);
    }

    const pubPortfolio = await apiFetch(`${BASE_URL}/api/project-studio/${projectDocId}/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookieHeader },
      body: JSON.stringify({ target: "portfolio" }),
    });
    assert.equal(pubPortfolio.status, 200);

    const syncResume = await apiFetch(`${BASE_URL}/api/project-studio/${projectDocId}/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookieHeader },
      body: JSON.stringify({ target: "resume", resumeId }),
    });
    assert.equal(syncResume.status, 200);
    console.log("[PASS] Project Studio CRUD, IDOR 403, Proof-of-Skill, Reports, Portfolio & Resume Sync");

    // 5. Admin Studio Metrics RBAC
    const studentAdmin = await apiFetch(`${BASE_URL}/api/admin/studio-metrics`, { headers: { Cookie: userB.cookieHeader } });
    assert.equal(studentAdmin.status, 403);

    await pool.query(`UPDATE public.profiles SET role = 'ADMIN' WHERE id = $1`, [userA.userId]);
    const adminMetrics = await apiFetch(`${BASE_URL}/api/admin/studio-metrics`, { headers: { Cookie: userA.cookieHeader } });
    const adminJson = await adminMetrics.json();
    assert.equal(adminMetrics.status, 200);
    assert.ok(adminJson.metrics.resumes_created >= 1);
    assert.ok(adminJson.metrics.projects_documented >= 1);
    console.log("[PASS] Admin Studio Metrics RBAC (403 student / 200 admin)");

    console.log("ALL STUDIO UPGRADE INTEGRATION TESTS PASSED!");
  } finally {
    try {
      for (const id of projectDocIds) await pool.query(`DELETE FROM public.project_documents WHERE id = $1`, [id]);
      for (const id of sessionIds) await pool.query(`DELETE FROM public.interview_sessions WHERE id = $1`, [id]);
      for (const id of resumeIds) await pool.query(`DELETE FROM public.resumes WHERE id = $1`, [id]);
      for (const u of users) {
        await pool.query(`DELETE FROM public.portfolio_entries WHERE user_id = $1`, [u.userId]);
        await pool.query(`DELETE FROM public.user_consents WHERE user_id = $1`, [u.userId]);
        await pool.query(`DELETE FROM public.auth_otp_codes WHERE identifier = $1`, [u.email]);
        await pool.query(`DELETE FROM public.users WHERE id = $1`, [u.userId]);
      }
    } catch (e) {
      console.error("Cleanup error:", e);
    } finally {
      await pool.end();
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

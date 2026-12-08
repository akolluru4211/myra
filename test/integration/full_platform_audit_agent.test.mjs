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

function loadDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return null;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const m = line.match(/^DATABASE_URL=(.+)$/);
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  }
  return null;
}

async function waitForServer(url, timeoutMs = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await apiFetch(`${url}/api/auth/session`);
      if (res.status > 0 && res.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 800));
  }
  throw new Error(`Server at ${url} did not become ready within ${timeoutMs}ms`);
}

function extractCookieValue(setCookieHeaders, cookieName) {
  for (const header of setCookieHeaders) {
    const match = header.match(new RegExp(`(?:^|,)\\s*${cookieName}=([^;]+)`));
    if (match) return match[1];
  }
  return null;
}

async function main() {
  console.log(`[AuditAgent] Waiting for Next.js server at ${BASE_URL}...`);
  await waitForServer(BASE_URL);
  console.log("[AuditAgent] Server is ready.");

  const dbUrl = loadDatabaseUrl();
  assert.ok(dbUrl, "DATABASE_URL is required in .env.local");
  const email = `audit_agent_${Date.now()}@edworld.test`;
  const password = "TestPassword123!";
  const otp = "719283";
  const salt = process.env.OTP_SALT || "edworld-secure-otp-salt-2026";
  const hashedOtp = crypto.createHmac("sha256", salt).update(`${email}:${otp}`).digest("hex");
  let userId = null;

  const results = [];
  const record = (area, target, status, ok, detail = "") => {
    results.push({ area, target, status, ok, detail });
    const tag = ok ? "PASS" : "FAIL";
    console.log(`[${tag}] [${area}] ${target} -> HTTP ${status}${detail ? ` (${detail})` : ""}`);
  };

  try {
    // Seed OTP & sign up temporary 18+ student
    const nowMs = Date.now();
    const pool = new pg.Pool({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
    try {
      await pool.query(`DELETE FROM public.auth_otp_codes WHERE identifier = $1`, [email]);
      await pool.query(
        `INSERT INTO public.auth_otp_codes (identifier, purpose, hashed_otp, expires_at, resend_available_at, attempts, max_attempts, used, created_at)
         VALUES ($1, 'signup', $2, $3, $4, 0, 5, false, $4)`,
        [email, hashedOtp, nowMs + 600_000, nowMs]
      );
    } finally {
      await pool.end();
    }

    const signupRes = await apiFetch(`${BASE_URL}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Full Audit Agent",
        email,
        password,
        otp,
        dob: "2001-06-15",
        careerStage: "UNDERGRAD",
        username: `auditagent_${Date.now()}`,
      }),
    });
    const signupData = await signupRes.json();
    assert.equal(signupRes.status, 200, `Signup failed: ${JSON.stringify(signupData)}`);
    userId = signupData.user.id;

    const setCookies = signupRes.headers.getSetCookie
      ? signupRes.headers.getSetCookie()
      : [signupRes.headers.get("set-cookie") || ""];
    const token = extractCookieValue(setCookies, "edworld_session");
    assert.ok(token, "Expected edworld_session cookie");
    const authHeaders = { Cookie: `edworld_session=${token}` };

    // 1. Pages sweep (all core student & landing pages)
    const pages = [
      ["Landing", "/"],
      ["Auth", "/login"],
      ["Dashboard", "/dashboard"],
      ["ATS Resumes", "/resumes"],
      ["Mock Interviews", "/interviews"],
      ["Aptitude Tests", "/aptitude"],
      ["DSA Sandbox", "/dsa"],
      ["EdLearn", "/learn"],
      ["EdBuild", "/edbuild"],
      ["EdSquad", "/squads"],
      ["EdThon", "/ed-thon"],
      ["Events", "/events"],
      ["EdMail", "/edmail"],
      ["EdMessages", "/messages"],
      ["Networking", "/network"],
      ["Career Copilot", "/career"],
      ["Career Branding", "/career/branding"],
      ["Career Applications", "/career/applications"],
      ["Jobs Board", "/jobs"],
      ["Career Evidence", "/career/evidence"],
      ["Profile QR", "/profile"],
      ["Billing", "/settings/billing"],
      ["Pricing", "/pricing"],
    ];

    for (const [area, p] of pages) {
      const r = await apiFetch(`${BASE_URL}${p}`, { headers: authHeaders, redirect: "manual" });
      const ok = r.status === 200 || r.status === 307 || r.status === 302;
      record(area, `PAGE ${p}`, r.status, ok);
    }

    // 2. API GET sweep across all modules
    const getApis = [
      ["Health", "/api/health/liveness"],
      ["Health AI", "/api/health/ai"],
      ["OpenAPI Docs", "/api/docs"],
      ["Session", "/api/auth/session"],
      ["MCP Tools", "/api/mcp/tools"],
      ["Billing Status", "/api/billing/status"],
      ["Aptitude Daily", "/api/aptitude/daily"],
      ["DSA Topics", "/api/dsa/topics"],
      ["Interview Bank", "/api/interview/question-bank"],
      ["EdLearn Catalog", "/api/edlearn/catalog"],
      ["Learn Courses", "/api/learn/courses"],
      ["EdBuild Groups", "/api/edbuild/groups"],
      ["Events / EdThon", "/api/events"],
      ["EdMail Mailbox", `/api/edmail/mailbox?userId=${userId}`],
      ["Network Members", `/api/network/members?userId=${userId}`],
      ["Network Connections", `/api/network/connections?userId=${userId}`],
      ["Network Messages", `/api/network/messages?userId=${userId}&countOnly=true`],
      ["Career Graph", "/api/career/graph"],
      ["Career Branding", "/api/career/branding"],
      ["Career Readiness", "/api/career/readiness"],
      ["Career Evidence", `/api/career/evidence?userId=${userId}`],
    ];

    for (const [area, ep] of getApis) {
      const r = await apiFetch(`${BASE_URL}${ep}`, { headers: authHeaders });
      const ok = r.status >= 200 && r.status < 300;
      let detail = "";
      if (!ok) {
        const body = await r.text().catch(() => "");
        detail = body.slice(0, 120);
      }
      record(area, `GET ${ep}`, r.status, ok, detail);
    }

    // 3. Functional POST checks (MCP Execute, Interview TTS, Resume Tailor/Match)
    const toolsRes = await apiFetch(`${BASE_URL}/api/mcp/tools`, { headers: authHeaders });
    const toolsJson = await toolsRes.json().catch(() => ({}));
    const firstTool = toolsJson?.tools?.[0]?.name || "list_public_events";
    const mcpExec = await apiFetch(`${BASE_URL}/api/mcp/execute`, {
      method: "POST",
      headers: { ...authHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ tool: firstTool, params: {} }),
    });
    record("MCP Execute", `POST /api/mcp/execute (${firstTool})`, mcpExec.status, mcpExec.status === 200);

    const ttsRes = await apiFetch(`${BASE_URL}/api/interview/tts`, {
      method: "POST",
      headers: { ...authHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Tell me about a project you built.", voiceId: "elena-tech-lead" }),
    });
    record("Interview TTS", "POST /api/interview/tts", ttsRes.status, ttsRes.status === 200);

    // 4. Unauthenticated / RBAC 401/403 strictness check
    const strict401 = [
      "/api/auth/session",
      "/api/billing/status",
      "/api/career/graph",
      "/api/admin/overview",
    ];
    for (const ep of strict401) {
      const r = await apiFetch(`${BASE_URL}${ep}`);
      record("Auth Guard", `UNAUTH GET ${ep}`, r.status, r.status === 401);
    }
    const cohortStudentRes = await apiFetch(`${BASE_URL}/api/edbuild/cohorts`, { headers: authHeaders });
    record("EdBuild Cohorts RBAC", "STUDENT GET /api/edbuild/cohorts", cohortStudentRes.status, cohortStudentRes.status === 403);

    // 5. Strict No-Bypass Checks: /dashboard must redirect unauthenticated users; spoofed x-user-id must return 401
    const unauthDash = await apiFetch(`${BASE_URL}/dashboard`, { redirect: "manual" });
    const dashLoc = unauthDash.headers.get("location") || "";
    record(
      "No-Bypass Guard",
      "UNAUTH PAGE /dashboard",
      unauthDash.status,
      (unauthDash.status === 307 || unauthDash.status === 302) && dashLoc.includes("/login")
    );

    const fakeAuthCookie = { Cookie: "edworld_auth=true", "x-user-id": userId };
    const spoofDash = await apiFetch(`${BASE_URL}/dashboard`, { headers: fakeAuthCookie, redirect: "manual" });
    record(
      "No-Bypass Guard",
      "SPOOFED edworld_auth=true /dashboard",
      spoofDash.status,
      spoofDash.status === 307 || spoofDash.status === 302
    );

    const spoofConn = await apiFetch(`${BASE_URL}/api/network/connections`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-user-id": userId },
      body: JSON.stringify({ receiverId: "00000000-0000-0000-0000-000000000001" }),
    });
    record("No-Bypass Guard", "SPOOFED x-user-id POST /api/network/connections", spoofConn.status, spoofConn.status === 401);

    const spoofMsg = await apiFetch(`${BASE_URL}/api/network/messages?userId=${userId}`, {
      headers: { "x-user-id": userId },
    });
    record("No-Bypass Guard", "SPOOFED x-user-id GET /api/network/messages", spoofMsg.status, spoofMsg.status === 401);

    const failed = results.filter((x) => !x.ok);
    console.log(`\n[AuditAgent Summary] Total: ${results.length}, Passed: ${results.length - failed.length}, Failed: ${failed.length}`);
    if (failed.length > 0) {
      console.error("[AuditAgent Failures]:", JSON.stringify(failed, null, 2));
      process.exitCode = 1;
    }
  } finally {
    if (userId && dbUrl) {
      const pool = new pg.Pool({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
      try {
        await pool.query(`DELETE FROM public.audit_logs WHERE actor_id = $1::text`, [userId]);
        await pool.query(`DELETE FROM public.profiles WHERE id = $1::uuid`, [userId]);
        await pool.query(`DELETE FROM public.users WHERE id = $1::uuid`, [userId]);
        await pool.query(`DELETE FROM auth.users WHERE id = $1::uuid`, [userId]);
        console.log(`[Cleanup] Removed audit user ${userId}.`);
      } catch (e) {
        console.warn("[Cleanup Warning]:", e.message);
      } finally {
        await pool.end();
      }
    }
  }
}

main().catch((err) => {
  console.error("[AuditAgent Fatal]:", err);
  process.exit(1);
});

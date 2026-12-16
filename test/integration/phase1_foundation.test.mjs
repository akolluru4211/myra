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

async function waitForServer(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await apiFetch(`${url}/api/auth/session`);
      if (r.status > 0 && r.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 800));
  }
  throw new Error("Server not ready");
}

async function createTestUser(pool, tag) {
  const ts = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const email = `phase1_${tag.toLowerCase()}_${ts}@edworld.test`;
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
      name: `Phase1 ${tag}`,
      email,
      password,
      otp,
      dob: "2001-03-15",
      careerStage: "UNDERGRAD",
      username: `p1_${tag.toLowerCase()}_${ts}`.slice(0, 28),
    }),
  });
  const signupData = await signupRes.json();
  assert.equal(signupRes.status, 200, `Signup failed: ${JSON.stringify(signupData)}`);
  const setCookies = signupRes.headers.getSetCookie
    ? signupRes.headers.getSetCookie()
    : [signupRes.headers.get("set-cookie") || ""];
  const cookie = extractCookieValue(setCookies, "edworld_session");
  assert.ok(cookie, "Missing edworld_session");
  return { userId: signupData.user.id, email, cookieHeader: `edworld_session=${cookie}` };
}

async function main() {
  await waitForServer(BASE_URL);
  const dbUrl = loadEnvVar("DATABASE_URL");
  assert.ok(dbUrl, "DATABASE_URL required");
  const pool = new pg.Pool({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  const users = [];

  try {
    const userA = await createTestUser(pool, "A");
    const userB = await createTestUser(pool, "B");
    users.push(userA, userB);

    // 1. Unauthenticated 401 checks
    for (const ep of ["/api/onboarding/preferences", "/api/dashboard/today", "/api/myra/chat"]) {
      const r = await apiFetch(`${BASE_URL}${ep}`);
      assert.equal(r.status, 401, `Expected 401 on ${ep}, got ${r.status}`);
    }
    console.log("[PASS] Unauthenticated 401 checks");

    // 2. Onboarding multi-select persistence
    const savePrefs = await apiFetch(`${BASE_URL}/api/onboarding/preferences`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookieHeader },
      body: JSON.stringify({ goals: ["manage_college_life", "pass_examinations", "find_friends"], skipped: false }),
    });
    assert.equal(savePrefs.status, 200);
    const getPrefs = await apiFetch(`${BASE_URL}/api/onboarding/preferences`, {
      headers: { Cookie: userA.cookieHeader },
    });
    const prefsJson = await getPrefs.json();
    assert.equal(getPrefs.status, 200);
    assert.deepEqual(prefsJson.preferences.goals, ["manage_college_life", "pass_examinations", "find_friends"]);
    console.log("[PASS] Onboarding multi-select save & persistence");

    // 3. EdToday personalized dashboard data
    const todayRes = await apiFetch(`${BASE_URL}/api/dashboard/today`, {
      headers: { Cookie: userA.cookieHeader },
    });
    const todayJson = await todayRes.json();
    assert.equal(todayRes.status, 200);
    assert.equal(todayJson.today.attendance, null, "Must not invent attendance records");
    assert.deepEqual(todayJson.today.goals, ["manage_college_life", "pass_examinations", "find_friends"]);
    console.log("[PASS] EdToday real DB aggregation & no invented attendance");

    // 4. Myra Chat: honest 503 when AI key unset + persisted user message + cross-account 403/isolation
    const myraPost = await apiFetch(`${BASE_URL}/api/myra/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookieHeader },
      body: JSON.stringify({ message: "Explain Big-O notation simply", quickAction: "explain_topic" }),
    });
    assert.ok([200, 503].includes(myraPost.status), `Expected 200 or 503 from Myra chat, got ${myraPost.status}`);

    const listConvs = await apiFetch(`${BASE_URL}/api/myra/chat`, { headers: { Cookie: userA.cookieHeader } });
    const listJson = await listConvs.json();
    assert.equal(listConvs.status, 200);
    assert.ok(listJson.conversations.length >= 1);
    const convId = listJson.conversations[0].id;

    // Cross-account 403
    const idorMyra = await apiFetch(`${BASE_URL}/api/myra/chat?conversationId=${convId}`, {
      headers: { Cookie: userB.cookieHeader },
    });
    assert.equal(idorMyra.status, 403);

    const delMyra = await apiFetch(`${BASE_URL}/api/myra/chat?conversationId=${convId}`, {
      method: "DELETE",
      headers: { Cookie: userA.cookieHeader },
    });
    assert.equal(delMyra.status, 200);
    console.log("[PASS] Myra AI persistence, 503 safety & cross-account 403");

    console.log("ALL PHASE 1 FOUNDATION INTEGRATION TESTS PASSED!");
  } finally {
    try {
      for (const u of users) {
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

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3007";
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

async function waitForServer(url, timeoutMs = 45000) {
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

async function run() {
  console.log(`[Test] Waiting for Next.js server at ${BASE_URL}...`);
  await waitForServer(BASE_URL);
  console.log("[Test] Server is ready.");

  const dbUrl = loadDatabaseUrl();
  const testEmail = `scale_auth_test_${Date.now()}@edworld.test`;
  let createdUserId = null;

  try {
    // 1. Test /api/auth/signup sets signed edworld_session (edw_tok_*) cookie
    const signupRes = await apiFetch(`${BASE_URL}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Scale Auth Tester",
        email: testEmail,
        password: "TestPassword123!",
        dob: "2002-05-15",
        careerStage: "UNDERGRAD",
        username: `scaletest_${Date.now()}`,
      }),
    });
    const signupData = await signupRes.json();
    assert.equal(signupRes.status, 200, `Signup failed: ${JSON.stringify(signupData)}`);
    assert.equal(signupData.success, true);
    createdUserId = signupData.user?.id;
    assert.ok(createdUserId, "Signup must return user.id");

    const setCookies = signupRes.headers.getSetCookie
      ? signupRes.headers.getSetCookie()
      : [signupRes.headers.get("set-cookie") || ""];
    const sessionToken = extractCookieValue(setCookies, "edworld_session");
    assert.ok(sessionToken && sessionToken.startsWith("edw_tok_"), `Expected edw_tok_* cookie, got: ${sessionToken}`);
    console.log("[PASS] Signup issued signed edw_tok_* httpOnly session cookie.");

    const authHeaders = { Cookie: `edworld_session=${sessionToken}` };

    // 2. Verify /api/auth/session recognizes the edw_tok_* cookie
    const sessRes = await apiFetch(`${BASE_URL}/api/auth/session`, { headers: authHeaders });
    const sessData = await sessRes.json();
    assert.equal(sessRes.status, 200, `Expected 200 from /api/auth/session, got ${sessRes.status}`);
    assert.equal(sessData.authenticated, true);
    assert.equal(sessData.userId, createdUserId);
    console.log("[PASS] /api/auth/session authenticated edw_tok_* user.");

    // 3. Verify /api/mcp/tools and /api/mcp/execute accept edw_tok_* session
    const toolsRes = await apiFetch(`${BASE_URL}/api/mcp/tools`, { headers: authHeaders });
    const toolsData = await toolsRes.json();
    assert.equal(toolsRes.status, 200);
    assert.equal(toolsData.success, true);
    assert.ok(Array.isArray(toolsData.tools) && toolsData.tools.length > 0, "Expected non-empty MCP tools list");
    console.log(`[PASS] /api/mcp/tools returned ${toolsData.tools.length} authorized tools.`);

    const firstTool = toolsData.tools[0]?.name || "list_public_events";
    const execRes = await apiFetch(`${BASE_URL}/api/mcp/execute`, {
      method: "POST",
      headers: { ...authHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ tool: firstTool, params: {} }),
    });
    assert.notEqual(execRes.status, 401, "Authenticated edw_tok_* user must not get 401 on /api/mcp/execute");
    console.log(`[PASS] /api/mcp/execute accepted edw_tok_* session (status ${execRes.status}).`);

    // 4. Verify previously supabase.auth.getUser()-only routes do not return 401 for edw_tok_* users
    const protectedEndpoints = [
      "/api/career/applications",
      "/api/career/branding",
      "/api/career/graph",
      "/api/career/readiness",
      "/api/edbuild/groups",
      "/api/performance/overview",
      "/api/performance/daily-recommendation",
    ];
    for (const ep of protectedEndpoints) {
      const res = await apiFetch(`${BASE_URL}${ep}`, { headers: authHeaders });
      assert.notEqual(res.status, 401, `Endpoint ${ep} returned 401 for authenticated edw_tok_* user`);
    }
    console.log(`[PASS] All ${protectedEndpoints.length} unified career/edbuild/performance routes accepted edw_tok_* session.`);

    // 5. Verify unauthenticated requests are still strictly rejected with 401
    const strict401Endpoints = [
      { method: "GET", path: "/api/auth/session" },
      { method: "POST", path: "/api/mcp/execute", body: { tool: "test" } },
      { method: "GET", path: "/api/career/applications" },
      { method: "GET", path: "/api/career/graph" },
      { method: "GET", path: "/api/performance/overview" },
      { method: "GET", path: "/api/admin/overview" },
      { method: "GET", path: "/api/employer/jobs" },
    ];
    for (const ep of strict401Endpoints) {
      const res = await apiFetch(`${BASE_URL}${ep.path}`, {
        method: ep.method,
        headers: ep.body ? { "Content-Type": "application/json" } : undefined,
        body: ep.body ? JSON.stringify(ep.body) : undefined,
      });
      assert.equal(res.status, 401, `Expected 401 for unauthenticated ${ep.method} ${ep.path}, got ${res.status}`);
    }
    console.log(`[PASS] All ${strict401Endpoints.length} protected endpoints strictly returned 401 when unauthenticated.`);

    // 6. Verify health, docs, and key pages return 200 OK
    const pagesAndHealth = [
      "/",
      "/login",
      "/dashboard",
      "/edbuild",
      "/careers",
      "/pricing",
      "/api/health/liveness",
      "/api/health/ai",
      "/api/docs",
    ];
    for (const p of pagesAndHealth) {
      const res = await apiFetch(`${BASE_URL}${p}`, { headers: authHeaders, redirect: "manual" });
      assert.ok(res.status === 200 || res.status === 307 || res.status === 302, `Expected 200/redirect on ${p}, got ${res.status}`);
    }
    console.log(`[PASS] All ${pagesAndHealth.length} key pages and health/docs endpoints responded cleanly.`);
  } finally {
    if (createdUserId && dbUrl) {
      const pool = new pg.Pool({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
      try {
        await pool.query(`DELETE FROM public.audit_logs WHERE actor_id = $1::text`, [createdUserId]);
        await pool.query(`DELETE FROM public.profiles WHERE id = $1::uuid`, [createdUserId]);
        await pool.query(`DELETE FROM public.users WHERE id = $1::uuid`, [createdUserId]);
        await pool.query(`DELETE FROM auth.users WHERE id = $1::uuid`, [createdUserId]);
        console.log(`[Cleanup] Removed test user ${createdUserId}.`);
      } catch (cleanupErr) {
        console.warn("[Cleanup Warning]:", cleanupErr.message);
      } finally {
        await pool.end();
      }
    }
  }
}

run().catch((err) => {
  console.error("[Test Failed]:", err);
  process.exit(1);
});

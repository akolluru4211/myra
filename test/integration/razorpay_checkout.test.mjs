import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3009";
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

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  const vars = {};
  if (!fs.existsSync(envPath)) return vars;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.+)$/);
    if (m) vars[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
  return vars;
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

  const envVars = loadEnvLocal();
  const dbUrl = process.env.DATABASE_URL || envVars.DATABASE_URL;
  const keySecret = process.env.RAZORPAY_KEY_SECRET || envVars.RAZORPAY_KEY_SECRET;
  const expectedKeyId = process.env.RAZORPAY_KEY_ID || envVars.RAZORPAY_KEY_ID;
  assert.ok(keySecret, "RAZORPAY_KEY_SECRET must be set in .env.local");
  assert.ok(expectedKeyId, "RAZORPAY_KEY_ID must be set in .env.local");

  const testEmail = `rzp_test_${Date.now()}@edworld.test`;
  let createdUserId = null;

  try {
    // 1. Unauthenticated create-order must return 401
    const unauthRes = await apiFetch(`${BASE_URL}/api/billing/create-order`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan: "pro", cycle: "monthly" }),
    });
    assert.equal(unauthRes.status, 401, `Expected 401 when unauthenticated, got ${unauthRes.status}`);
    console.log("[PASS] Unauthenticated /api/billing/create-order returned 401.");

    // 2. Sign up an 18+ test user to get an authenticated session cookie
    const signupRes = await apiFetch(`${BASE_URL}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Razorpay Test Student",
        email: testEmail,
        password: "TestPassword123!",
        dob: "2001-04-10",
        careerStage: "UNDERGRAD",
        username: `rzptest_${Date.now()}`,
      }),
    });
    const signupData = await signupRes.json();
    assert.equal(signupRes.status, 200, `Signup failed: ${JSON.stringify(signupData)}`);
    createdUserId = signupData.user?.id;

    const setCookies = signupRes.headers.getSetCookie
      ? signupRes.headers.getSetCookie()
      : [signupRes.headers.get("set-cookie") || ""];
    const sessionToken = extractCookieValue(setCookies, "edworld_session");
    assert.ok(sessionToken, "Expected edworld_session cookie from signup");
    const authHeaders = {
      Cookie: `edworld_session=${sessionToken}`,
      "Content-Type": "application/json",
    };

    // 3. Before payment verification, /api/billing/status must show free plan
    const preStatusRes = await apiFetch(`${BASE_URL}/api/billing/status`, { headers: authHeaders });
    const preStatusData = await preStatusRes.json();
    assert.equal(preStatusRes.status, 200);
    assert.equal(preStatusData.subscription.plan, "free");
    assert.equal(preStatusData.expiry.isExpiringSoon, false);
    console.log("[PASS] Before payment, /api/billing/status returned free plan.");

    // 4. Amount < 100 paise must return 400
    const lowAmtRes = await apiFetch(`${BASE_URL}/api/billing/create-order`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ amount: 50 }),
    });
    assert.equal(lowAmtRes.status, 400, `Expected 400 for amount < 100 paise, got ${lowAmtRes.status}`);
    console.log("[PASS] /api/billing/create-order rejected amount < 100 paise with 400.");

    // 4. Valid order creation against live Razorpay Test API
    const orderRes = await apiFetch(`${BASE_URL}/api/billing/create-order`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ plan: "pro", cycle: "monthly" }),
    });
    const orderData = await orderRes.json();
    assert.equal(orderRes.status, 200, `Order creation failed: ${JSON.stringify(orderData)}`);
    assert.equal(orderData.success, true);
    assert.ok(orderData.order_id && orderData.order_id.startsWith("order_"), `Expected real order_id, got ${orderData.order_id}`);
    assert.equal(orderData.amount, 4900);
    assert.equal(orderData.currency, "INR");
    assert.equal(orderData.keyId, expectedKeyId);
    console.log(`[PASS] Created live Razorpay test order: ${orderData.order_id} (${orderData.amount} ${orderData.currency}).`);

    // 5. Verify endpoint: missing fields -> 400
    const missingVerifyRes = await apiFetch(`${BASE_URL}/api/billing/verify`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ razorpay_order_id: orderData.order_id }),
    });
    assert.equal(missingVerifyRes.status, 400, `Expected 400 for missing verify fields, got ${missingVerifyRes.status}`);
    console.log("[PASS] /api/billing/verify rejected missing fields with 400.");

    // 6. Verify endpoint: invalid signature -> 400
    const fakePaymentId = `pay_test_${Date.now()}`;
    const badVerifyRes = await apiFetch(`${BASE_URL}/api/billing/verify`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        razorpay_order_id: orderData.order_id,
        razorpay_payment_id: fakePaymentId,
        razorpay_signature: "0".repeat(64),
        plan: "pro",
        cycle: "monthly",
      }),
    });
    assert.equal(badVerifyRes.status, 400, `Expected 400 for invalid signature, got ${badVerifyRes.status}`);
    console.log("[PASS] /api/billing/verify rejected invalid signature with 400.");

    // 7. Verify endpoint: valid HMAC-SHA256 signature -> 200
    const validSig = crypto
      .createHmac("sha256", keySecret)
      .update(`${orderData.order_id}|${fakePaymentId}`)
      .digest("hex");

    const goodVerifyRes = await apiFetch(`${BASE_URL}/api/billing/verify`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        razorpay_order_id: orderData.order_id,
        razorpay_payment_id: fakePaymentId,
        razorpay_signature: validSig,
        plan: "pro",
        cycle: "monthly",
      }),
    });
    const goodVerifyData = await goodVerifyRes.json();
    assert.equal(goodVerifyRes.status, 200, `Expected 200 for valid signature, got ${goodVerifyRes.status}: ${JSON.stringify(goodVerifyData)}`);
    assert.equal(goodVerifyData.success, true);
    assert.equal(goodVerifyData.plan, "pro");
    assert.ok(goodVerifyData.expiry?.expiryDayLabel, "Expected formatted expiryDayLabel");
    console.log("[PASS] /api/billing/verify accepted valid HMAC-SHA256 signature and activated plan.");

    // 8. Verify /api/billing/status now reflects active Pro plan + 30 days remaining
    const postStatusRes = await apiFetch(`${BASE_URL}/api/billing/status`, { headers: authHeaders });
    const postStatusData = await postStatusRes.json();
    assert.equal(postStatusRes.status, 200);
    assert.equal(postStatusData.subscription.plan, "pro");
    assert.equal(postStatusData.subscription.status, "active");
    assert.ok(postStatusData.expiry.daysRemaining >= 29 && postStatusData.expiry.daysRemaining <= 30);
    assert.equal(postStatusData.expiry.isExpiringSoon, false);
    assert.ok(postStatusData.paymentHistory.length >= 1, "Expected payment_history entry");
    console.log(`[PASS] /api/billing/status shows active Pro until ${postStatusData.expiry.expiryDayLabel} (${postStatusData.expiry.daysRemaining} days left).`);

    // 9. Simulate subscription within 10 days of expiry (+5 days) and verify 10-day reminder note
    if (dbUrl) {
      const pool = new pg.Pool({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
      try {
        await pool.query(
          `UPDATE public.subscriptions SET current_period_end = NOW() + INTERVAL '5 days' WHERE user_id = $1::uuid`,
          [createdUserId]
        );
      } finally {
        await pool.end();
      }

      const soonRes = await apiFetch(`${BASE_URL}/api/billing/status`, { headers: authHeaders });
      const soonData = await soonRes.json();
      assert.equal(soonRes.status, 200);
      assert.equal(soonData.expiry.isExpiringSoon, true);
      assert.ok(soonData.expiry.daysRemaining >= 4 && soonData.expiry.daysRemaining <= 6);
      assert.ok(
        soonData.expiry.expiryReminderNote && soonData.expiry.expiryReminderNote.includes("expires in"),
        `Expected 10-day expiryReminderNote, got: ${soonData.expiry.expiryReminderNote}`
      );
      console.log(`[PASS] 10-day expiry reminder active: "${soonData.expiry.expiryReminderNote}".`);
    }
  } finally {
    if (createdUserId && dbUrl) {
      const pool = new pg.Pool({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
      try {
        await pool.query(`DELETE FROM public.payment_history WHERE user_id = $1::uuid`, [createdUserId]).catch(() => {});
        await pool.query(`DELETE FROM public.subscriptions WHERE user_id = $1::uuid`, [createdUserId]).catch(() => {});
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

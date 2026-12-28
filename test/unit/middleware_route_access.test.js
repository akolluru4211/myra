/**
 * Focused Unit & Integration Tests: Middleware Route Access, Subdomain Resolution & Preview Tokens
 */

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const nextServer = require("next/server");

const { NextRequest } = nextServer;

const rootDir = path.resolve(__dirname, "../..");
const middlewareSourcePath = path.join(rootDir, "src/middleware.ts");
const middlewareSource = fs.readFileSync(middlewareSourcePath, "utf8");

const transpiledCode = ts.transpileModule(middlewareSource, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    esModuleInterop: true,
  },
}).outputText;

const previewTokenSource = fs.readFileSync(path.join(rootDir, "src/lib/auth/preview-token.ts"), "utf8");
const transpiledPreview = ts.transpileModule(previewTokenSource, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    esModuleInterop: true,
  },
}).outputText;

const previewTokenModule = {};
const previewFn = new Function("exports", "require", "process", transpiledPreview);
previewFn(previewTokenModule, require, { env: { PREVIEW_SECRET: "middleware-test-signing-secret" } });

function createMiddlewareInstance(options = {}) {
  const { env = {} } = options;

  const effectiveEnv = {
    ...process.env,
    ...env,
  };

  const moduleExports = {};
  const customRequire = (moduleName) => {
    if (moduleName === "next/server") return nextServer;
    if (moduleName === "@/lib/firewall/waf") {
      return {
        evaluateFirewall: () => ({ blocked: false, threatType: null }),
      };
    }
    if (moduleName === "@/lib/auth/oauth-request") {
      return require(path.join(rootDir, "src/lib/auth/oauth-request.ts"));
    }
    if (moduleName === "@/lib/auth/preview-token") {
      return previewTokenModule;
    }
    if (moduleName === "@/lib/auth/session-validator") {
      return {
        validateSession: (token) => {
          if (token === "sess_staff_admin") {
            return { valid: true, userId: "u-admin", role: "ADMIN" };
          }
          if (token === "sess_student") {
            return { valid: true, userId: "u-student", role: "STUDENT" };
          }
          return { valid: false };
        },
      };
    }
    return require(moduleName);
  };

  const fn = new Function("exports", "require", "process", transpiledCode);
  fn(moduleExports, customRequire, { env: effectiveEnv });
  return moduleExports;
}

describe("Middleware Route Access, Subdomains & Preview Token Suite", () => {
  it("serves known public brand assets without opening similarly named private routes",async()=>{
    const mw=createMiddlewareInstance();
    for(const asset of ['/edthon-team.png','/edthon-poster.png','/logo.png','/splash.png','/manifest.json']){
      const response=await mw.middleware(new NextRequest('https://www.edworld.co.in'+asset));
      assert.equal(response.status,200,asset);assert.equal(response.headers.get('location'),null,asset);
      assert.equal(response.headers.get('x-middleware-next'),'1',asset);
    }
    const privateRoute=await mw.middleware(new NextRequest('https://www.edworld.co.in/edthon-team.png/private'));
    assert.equal(privateRoute.status,307);
    const privateApi=await mw.middleware(new NextRequest('https://www.edworld.co.in/api/private.png'));
    assert.equal(privateApi.status,401);
  });
  // 1. Exact public matching vs similarly named private routes
  it("1. Exact public matching does not leak similarly named private routes", async () => {
    const mw = createMiddlewareInstance();

    // Intentionally public
    const reqPublic = new NextRequest(new URL("https://edworldco.in/about"));
    const resPublic = await mw.middleware(reqPublic);
    assert.equal(resPublic.status, 200);

    // Single segments can be portfolio handles. A nested private path must still require login.
    const reqPrivate = new NextRequest(new URL("https://edworldco.in/about-internal-dashboard/settings"));
    const resPrivate = await mw.middleware(reqPrivate);
    assert.equal(resPrivate.status, 307);
    assert.ok(resPrivate.headers.get("location").includes("/login?redirectUrl="));
  });

  // 2. Subdomain destination resolution happens BEFORE launch/access checks
  it("2. Subdomain rewrites are gated by Coming Soon mode", async () => {
    const mw = createMiddlewareInstance({
      env: { COMING_SOON_MODE: "true" },
    });

    // Subdomain request when coming soon is active
    const reqSub = new NextRequest(new URL("https://placeholder/"), {
      headers: { host: "career.edworldco.in" },
    });
    const resSub = await mw.middleware(reqSub);

    assert.ok(
      resSub.status === 307 || resSub.headers.get("x-coming-soon-gated") === "true",
      "Subdomain must not return rewrite before coming soon check"
    );
  });

  // 3. Client-controlled preview=true or fake cookies are rejected
  it("3. Client-controlled preview=true or forged cookie cannot bypass coming-soon", async () => {
    const mw = createMiddlewareInstance({
      env: { COMING_SOON_MODE: "true" },
    });

    // Unsigned query param
    const reqForgedQuery = new NextRequest(new URL("https://edworldco.in/dsa?preview=true"));
    const resForgedQuery = await mw.middleware(reqForgedQuery);
    assert.equal(resForgedQuery.status, 307);
    assert.ok(resForgedQuery.headers.get("location").includes("/?coming_soon=true"));

    // Unsigned cookie
    const reqForgedCookie = new NextRequest(new URL("https://edworldco.in/dsa"), {
      headers: { cookie: "edw_preview=true" },
    });
    const resForgedCookie = await mw.middleware(reqForgedCookie);
    assert.equal(resForgedCookie.status, 307);
    assert.ok(resForgedCookie.headers.get("location").includes("/?coming_soon=true"));
  });

  // 4. Authorized staff session allows preview access
  it("4. Authorized staff session allows preview during coming-soon", async () => {
    const mw = createMiddlewareInstance({
      env: { COMING_SOON_MODE: "true" },
    });

    const reqStaff = new NextRequest(new URL("https://edworldco.in/about"), {
      headers: { cookie: "edworld_session=sess_staff_admin" },
    });
    const resStaff = await mw.middleware(reqStaff);
    assert.equal(resStaff.status, 200);
  });

  // 5. Server-signed preview token allows signed-out preview browsing
  it("5. Server-signed preview token allows browsing, expired token is denied", async () => {
    const mw = createMiddlewareInstance({
      env: { COMING_SOON_MODE: "true" },
    });

    // Valid signed token
    const validToken = await previewTokenModule.generatePreviewToken("staff-1", 3600);
    const reqValidToken = new NextRequest(new URL(`https://edworldco.in/about?preview_token=${validToken}`));
    const resValidToken = await mw.middleware(reqValidToken);
    assert.equal(resValidToken.status, 200);

    // Expired token
    const expiredToken = await previewTokenModule.generatePreviewToken("staff-1", -10);
    const reqExpiredToken = new NextRequest(new URL(`https://edworldco.in/about?preview_token=${expiredToken}`));
    const resExpiredToken = await mw.middleware(reqExpiredToken);
    assert.equal(resExpiredToken.status, 307);
    assert.ok(resExpiredToken.headers.get("location").includes("/?coming_soon=true"));
  });

  // 6. Preview access does NOT bypass protected student/admin authorization
  it("6. Preview token does not grant access to protected student data", async () => {
    const mw = createMiddlewareInstance({
      env: { COMING_SOON_MODE: "true" },
    });

    const validToken = await previewTokenModule.generatePreviewToken("staff-1", 3600);
    // Student private dashboard with valid preview token but NO student session
    const reqDashboard = new NextRequest(new URL(`https://edworldco.in/dashboard?preview_token=${validToken}`));
    const resDashboard = await mw.middleware(reqDashboard);

    // Must still redirect to login for protected dashboard
    assert.equal(resDashboard.status, 307);
    assert.ok(resDashboard.headers.get("location").includes("/login?redirectUrl="));
  });

  // 7. Subdomain rewrites when coming-soon is OFF
  it("7. Subdomain rewrites function normally when coming-soon is off", async () => {
    const mw = createMiddlewareInstance({
      env: { COMING_SOON_MODE: "false" },
    });

    const reqLearn = new NextRequest(new URL("https://placeholder/dsa-mastery?tab=syllabus"), {
      headers: { host: "learn.edworld.co.in" },
    });
    const resLearn = await mw.middleware(reqLearn);
    const rewriteHeader = resLearn.headers.get("x-middleware-rewrite");
    assert.ok(rewriteHeader.includes("/learn/dsa-mastery"));
    assert.ok(rewriteHeader.includes("tab=syllabus"), "Original query parameters must be preserved");
  });

  it("allows hydration on recovery and learning routes without relaxing script policy", async () => {
    const mw = createMiddlewareInstance({ env: { NODE_ENV: "production", COMING_SOON_MODE: "false" } });
    const seenNonces = new Set();
    for (const url of [
      "https://www.edworld.co.in/auth/forgot-password",
      "https://www.edworld.co.in/auth/reset-password",
      "https://www.edworld.co.in/learn",
      "https://learn.edworld.co.in/",
    ]) {
      const response = await mw.middleware(new NextRequest(url, { headers: { host: new URL(url).host } }));
      assert.equal(response.status, 200);
      const policy = response.headers.get("content-security-policy");
      assert.match(policy, /script-src 'self' 'nonce-[^']+'/);
      assert.equal(response.headers.get("x-middleware-request-content-security-policy"), policy);
      assert.doesNotMatch(policy, /script-src[^;]*unsafe-(inline|eval)/);
      const nonce = policy.match(/'nonce-([^']+)'/)[1];
      assert.ok(!seenNonces.has(nonce), "Each response must have a fresh nonce");
      seenNonces.add(nonce);
    }
    const catalog = await mw.middleware(new NextRequest("https://www.edworld.co.in/api/edlearn/catalog"));
    assert.equal(catalog.status, 200);
    const privateApi = await mw.middleware(new NextRequest("https://www.edworld.co.in/api/edlearn/progress"));
    assert.equal(privateApi.status, 401);
  });
});

it("EdThon sharing routes expose only token-bound public pages", async()=>{
 const mw=createMiddlewareInstance({env:{COMING_SOON_MODE:"false",NEXT_PUBLIC_COMING_SOON:"false"}});
 const shared=await mw.middleware(new NextRequest("https://www.edworld.co.in/ed-thon/passports/"+"a".repeat(64)));
 assert.equal(shared.status,200);
 const privatePage=await mw.middleware(new NextRequest("https://www.edworld.co.in/ed-thon/career"));
 assert.notEqual(privatePage.status,200);
});

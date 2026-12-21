import test from "node:test";
import assert from "node:assert/strict";
import {
  getOnboardingEntryPath,
  resolveOnboardingReturnDestination,
  resolvePostSignInDestination,
} from "../../src/lib/auth/redirect-validator.ts";

const query = (path) => new URL(path, "https://edworld.co.in").searchParams;

test("EdThon deep link survives signup and incomplete sign-in", () => {
  const target = "/ed-thon/2027";
  const signupPath = getOnboardingEntryPath(query("/auth/signup?redirectUrl=%2Fed-thon%2F2027").get("redirectUrl"));
  const loginPath = resolvePostSignInDestination({
    role: "CLIENT",
    onboardingCompleted: false,
    requestedDestination: target,
  }).destination;
  assert.equal(signupPath, loginPath);
  assert.equal(resolveOnboardingReturnDestination(query(signupPath), "CLIENT"), target);
});

test("onboarding keeps query and fragment and supports legacy parameter names", () => {
  const target = "/ed-thon/2027?invite=team#register";
  assert.equal(resolveOnboardingReturnDestination(query(getOnboardingEntryPath(target))), target);
  for (const key of ["redirectUrl", "next"]) {
    assert.equal(resolveOnboardingReturnDestination(new URLSearchParams({ [key]: target })), target);
  }
});

test("direct onboarding goes to dashboard; unsafe, looping, and role-mismatched targets are rejected", () => {
  assert.equal(getOnboardingEntryPath(), "/onboarding");
  assert.equal(resolveOnboardingReturnDestination(query("/onboarding")), "/dashboard");
  for (const resume of ["https://example.com", "/onboarding/step", "/login", "/admin#reports"]) {
    assert.equal(resolveOnboardingReturnDestination(new URLSearchParams({ resume }), "CLIENT"), "/dashboard");
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { accountEmail, hasWorkoutScopes, workoutScopes } from "../lib/google-access.ts";

test("account entries require an exact email with no wildcard or domain grants", () => {
  assert.equal(accountEmail("  User+one@Example.ORG "), "user+one@example.org");
  for (const invalid of ["*@gmail.com", "@example.org", "a@b,c@d", "a b@x.org", null, {}]) {
    assert.equal(accountEmail(invalid), null);
  }
});

test("partial Google consent cannot enable the app", () => {
  assert.equal(hasWorkoutScopes(), false);
  assert.equal(hasWorkoutScopes(["openid", ...workoutScopes].join(" ")), true);
  for (const missing of workoutScopes) {
    assert.equal(hasWorkoutScopes(workoutScopes.filter(scope => scope !== missing).join(" ")), false);
  }
});

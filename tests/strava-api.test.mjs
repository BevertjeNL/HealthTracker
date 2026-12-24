import assert from "node:assert/strict";
import test from "node:test";
import { STRAVA_API_BASE_URL, StravaHttpError, hasActivityReadAll, stravaFailureLog } from "../src/lib/strava-api.ts";

test("uses the current API base URL until Strava confirms the new one", () => {
  assert.equal(STRAVA_API_BASE_URL, "https://www.strava.com/api/v3");
});

test("logs the Strava status and nothing from other errors", () => {
  assert.equal(
    stravaFailureLog("Strava sync", new StravaHttpError("token refresh", 401)),
    "Strava sync: Strava token refresh failed with status 401",
  );
  const leaky = stravaFailureLog("Strava sync", new Error("insert failed: synthetic-private-value"));
  assert.equal(leaky, "Strava sync: failed without a Strava HTTP status");
});

test("requires activity:read_all, comma or space separated", () => {
  assert.equal(hasActivityReadAll("read,activity:read_all"), true);
  assert.equal(hasActivityReadAll("read activity:read_all"), true);
  for (const scope of [null, "", "read", "read,activity:read"]) assert.equal(hasActivityReadAll(scope), false);
});

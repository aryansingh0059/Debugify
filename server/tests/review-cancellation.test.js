import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createReviewRequestGate, isReviewSnapshotCurrent } from "../../client/src/utils/reviewRequest.js";

const readClient = (path) => readFile(new URL(`../../client/src/${path}`, import.meta.url), "utf8");

test("review hook sends abort signals and cancels pending requests on unmount", async () => {
  const hook = await readClient("hooks/useCodeReview.js");
  assert.match(hook, /signal:\s*controller\.signal/);
  assert.match(hook, /requestGateRef\.current\.cancel\(\)/);
  assert.match(hook, /requestGateRef\.current\.isActive\(currentReqId\)/);
  const gate = createReviewRequestGate();
  const controller = new AbortController();
  gate.begin("mount-request", controller);
  gate.cancel(); // same cleanup path used by the hook's unmount effect
  assert.equal(controller.signal.aborted, true);
});

test("late reviews are rejected when source or language no longer matches", async () => {
  const [hook, page] = await Promise.all([
    readClient("hooks/useCodeReview.js"), readClient("pages/ReviewPage.jsx"),
  ]);
  assert.match(hook, /!isCurrent\(\)/);
  assert.match(page, /isReviewSnapshotCurrent\(/);
  assert.match(page, /code: codeRef\.current/);
  assert.match(page, /language: rawLanguageRef\.current/);
  assert.match(page, /cancelReview\('outdated'\)/);
  const snapshot = { code: "const n = 1", language: "javascript", session: "r1" };
  assert.equal(isReviewSnapshotCurrent(snapshot, { ...snapshot }), true);
  assert.equal(isReviewSnapshotCurrent(snapshot, { ...snapshot, code: "const n = 2" }), false);
  assert.equal(isReviewSnapshotCurrent(snapshot, { ...snapshot, language: "python" }), false);
});

test("overlapping requests abort the earlier transport and ignore its delayed response", async () => {
  const gate = createReviewRequestGate();
  const first = new AbortController();
  const second = new AbortController();
  gate.begin("first", first);
  gate.begin("second", second);
  assert.equal(first.signal.aborted, true);
  assert.equal(gate.isActive("first"), false);
  assert.equal(gate.isActive("second"), true);
  // A delayed first response cannot pass the same current-request guard used before state updates.
  const delayedResultMayCommit = gate.isActive("first");
  assert.equal(delayedResultMayCommit, false);
  gate.cancel();
  assert.equal(second.signal.aborted, true);
});

test("UI exposes explicit cancellation and prevents a second active submission", async () => {
  const [page, panel] = await Promise.all([
    readClient("pages/ReviewPage.jsx"), readClient("components/ReviewPanel.jsx"),
  ]);
  assert.match(page, /analysisStartingRef\.current \|\| loading/);
  assert.match(page, /onCancelReview=\{\(\) => cancelReview\('cancelled'\)\}/);
  assert.match(panel, /CANCEL REVIEW/);
});

test("request errors preserve actionable categories and cancellation is not a failure", async () => {
  const hook = await readClient("hooks/useCodeReview.js");
  for (const category of ["timeout", "network", "rate-limit", "provider"]) assert.ok(hook.includes(`kind: '${category}'`));
  assert.match(hook, /setRequestState\('cancelled'\)/);
  assert.match(hook, /setRequestState\('failed'\)/);
  assert.match(hook, /setLoading\(false\)/);
});

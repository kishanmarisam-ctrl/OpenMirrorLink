import { test } from "node:test";
import assert from "node:assert/strict";
import { castAction, CastPermission } from "../src/main/cast";

test("casting only dispatches fixed Windows actions", () => {
  assert.equal(castAction("launch"), "cast-open");
  assert.equal(castAction("preview"), "cast-window");
  assert.equal(castAction("projection"), "ms-settings:project");
  assert.equal(castAction("features"), "ms-settings:optionalfeatures");
  for (const input of [
    null,
    "",
    "ms-settings:privacy",
    "window:21:0",
    ["launch"],
    "__proto__",
  ])
    assert.throws(() => castAction(input), /Unknown cast action/);
});

test("a single video-only user gesture can preview only the verified receiver", () => {
  const grant = new CastPermission();
  assert.equal(grant.approve(["video"]), false);
  for (const invalid of [
    "0",
    "-1",
    "4294967296",
    "1\n2",
    "screen:0:0",
    "window:5:0",
    "",
  ])
    assert.throws(() => grant.prepare(invalid), /Invalid/);
  grant.prepare("1234");
  assert.equal(grant.approve(["audio", "video"]), false);
  assert.equal(grant.approve(["video"]), true);
  assert.equal(grant.approve(["video"]), false);
  assert.deepEqual(grant.take(true, true, false), {
    video: { id: "window:1234:0", name: "Wireless Display" },
  });
  assert.equal(grant.take(true, true, false), null);
  for (const [gesture, video, audio] of [
    [false, true, false],
    [true, true, true],
    [true, false, false],
  ]) {
    grant.prepare("5432");
    grant.approve(["video"]);
    assert.equal(grant.take(gesture, video, audio), null);
  }
});

test("receiver permissions expire and can be canceled on blur or reload", (t) => {
  const grant = new CastPermission();
  let now = 10000;
  t.mock.method(Date, "now", () => now);
  grant.prepare("55");
  now += 2100;
  assert.equal(grant.approve(["video"]), false);
  grant.prepare("55");
  grant.approve(["video"]);
  grant.clear();
  assert.equal(grant.take(true, true, false), null);
});

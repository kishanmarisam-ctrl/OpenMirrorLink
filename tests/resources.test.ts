import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resourceUrl } from "../src/shared/resources";

const repo = "https://github.com/kishanmarisam-ctrl/OpenMirrorLink";

test("Settings, README and Partner Center point to the same public documents", () => {
  const guide = readFileSync("docs/microsoft-store.md", "utf8");
  const readme = readFileSync("README.md", "utf8");
  for (const id of ["privacy", "support"]) {
    const file = id.toUpperCase() + ".md";
    const url = repo + "/blob/main/" + file;
    assert.equal(resourceUrl(id), url);
    assert.ok(readme.includes("(" + url + ")"));
    assert.ok(guide.includes(url));
    assert.ok(readFileSync(file, "utf8").includes("(" + repo + "/issues)"));
  }
});

test("browser IPC rejects URLs, inherited names and coerced arguments", () => {
  for (const value of [
    repo,
    "https://example.com",
    "file:///C:/",
    "javascript:alert(1)",
    "support?data=1",
    "__proto__",
    "toString",
    "constructor",
    "privacy\n",
    ["privacy"],
    { id: "support" },
    null,
    undefined,
    1,
  ])
    assert.throws(() => resourceUrl(value), /Unknown resource/);
});

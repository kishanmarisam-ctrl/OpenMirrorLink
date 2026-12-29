import { chromium } from "@playwright/test";
import { readFile } from "node:fs/promises";

import { resolve } from "node:path";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  channel: process.env.CHROME_PATH ? undefined : "chrome",
});
try {
  const page = await browser.newPage({
    viewport: { width: 1220, height: 760 },
  });
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.addInitScript(
    (bytes) => {
      const channels = { status: new Set(), frame: new Set() };
      const on = (event, listener) => {
        channels[event].add(listener);
        return () => channels[event].delete(listener);
      };
      const emit = (name, value) => channels[name].forEach((cb) => cb(value));
      let generation = 0;
      const w = globalThis;
      w.opened = [];
      w.actions = [];
      w.captures = [];
      w.feeds = new Map();
      w.mirror = {
        openResource: async (id) => {
          if (w.failOpen) throw Error("No browser");
          w.opened.push(id);
        },
        list: async () => [
          { id: "test-android", state: "device", name: "Test phone" },
        ],
        status: (cb) => on("status", cb),
        frame: (cb) => on("frame", cb),
        start: async (id, quality) => {
          const g = ++generation;
          emit("status", {
            id,
            generation: g,
            mode: id === "ios" ? "Mirroring" : "Direct Control",
            detail: "fixture",
          });
          const send = () =>
            emit("frame", {
              id,
              generation: g,
              time: Date.now(),
              bytes: new Uint8Array(bytes),
              key: true,
            });
          w.feeds.set(id, { quality, send });
          send();
        },
        stop: async (id) => {
          w.feeds.delete(id);
        },
        select: () => {},
        input: (id, g, e) => w.actions.push({ id, g, ...e }),
        save: async (ext, b) => {
          w.captures.push([ext, b.length]);
          if (w.delaySave)
            await new Promise((resolve) => {
              w.finishSave = resolve;
            });
          return "capture." + ext;
        },
      };
    },
    [...(await readFile("tests/frame.h264"))],
  );
  await page.route("https://mirrorlink.test/**", (route) => {
    const file = new URL(route.request().url()).pathname.slice(1);
    return ["index.html", "app.css", "app.js"].includes(file)
      ? route.fulfill({ path: resolve("dist", file) })
      : route.abort();
  });
  await page.goto("https://mirrorlink.test/index.html");
  await page.getByText("Connect your first device").waitFor();
  if (process.env.CAPTURE) await page.screenshot({ path: process.env.CAPTURE });
  await page.getByTitle("Light theme").click();
  await page.getByTitle("Dark theme").click();
  await page.getByText("Test phone").click();
  const first = page.locator("canvas").first();
  await first.waitFor({ state: "visible" });
  await page.getByText("AirPlay receiver").click();
  await page.getByText("Start receiver").click();
  const second = page.locator("canvas").nth(1);
  await second.waitFor({ state: "visible" });
  assert.deepEqual(
    await page
      .locator("canvas")
      .evaluateAll((elements) =>
        elements.map((c) => [
          c.width,
          c.height,
          c.getContext("2d").getImageData(40, 40, 1, 1).data[2] > 190,
        ]),
      ),
    [
      [320, 180, true],
      [320, 180, true],
    ],
  );
  const crop = page.getByTitle("Crop portrait padding (9:19.5)");
  await crop.click();
  assert.equal(await second.evaluate((c) => c.width), 83);
  await crop.click();
  assert.equal(await second.evaluate((c) => c.width), 320);
  await first.click();
  await page.keyboard.press("a");
  await page.mouse.wheel(0, 100);
  await second.click();
  await page.keyboard.press("b");
  const input = await page.evaluate(() =>
    globalThis.actions.filter((e) => e.type !== "release"),
  );
  assert.deepEqual(
    input.map((i) => i.type),
    ["down", "up", "key", "scroll"],
  );
  assert.ok(input.every((e) => e.id === "test-android"));
  await page.getByTitle("Screenshot").first().click();
  await page.waitForFunction(() => globalThis.captures.length === 1);
  assert.ok(await page.evaluate(() => globalThis.captures[0][1] > 100));
  await page.getByTitle("Record video").first().click();
  await first.evaluate(async (c) => {
    const ctx = c.getContext("2d");
    for (let i = 0; i < 12; i++) {
      await new Promise((resolve) => globalThis.requestAnimationFrame(resolve));
      ctx.fillRect(i * 4, 0, 4, 4);
    }
  });
  await page.getByTitle("Stop recording").click();
  await page.waitForFunction(() => globalThis.captures.length === 2);
  const clip = await page.evaluate(() => globalThis.captures[1]);
  assert.equal(clip[0], "webm");
  assert.ok(clip[1] > 100);
  // A close request must stop the recorder and protect the asynchronous
  // write even when its panel has already gone away.
  await page.evaluate(() => {
    globalThis.delaySave = true;
  });
  await page.getByTitle("Record video").last().click();
  await second.evaluate(async (c) => {
    for (let i = 0; i < 8; i++) {
      await new Promise((resolve) => globalThis.requestAnimationFrame(resolve));
      c.getContext("2d").fillRect(i * 4, 0, 4, 4);
    }
  });
  const canClose = () =>
    page.evaluate(() =>
      globalThis.dispatchEvent(
        new globalThis.Event("beforeunload", { cancelable: true }),
      ),
    );
  assert.equal(await canClose(), false);
  await page.waitForFunction(() => !!globalThis.finishSave);
  await page.getByTitle("Disconnect", { exact: true }).last().click();
  assert.equal(await canClose(), false);
  await page.evaluate(() => globalThis.finishSave());
  assert.equal(await canClose(), true);
  assert.equal(await page.evaluate(() => globalThis.captures.length), 3);
  assert.equal(await page.locator("canvas").count(), 1);
  await page.setViewportSize({ width: 800, height: 540 });
  await page.getByTitle("Stream settings").click();
  const privacy = page.getByRole("link", { name: "Privacy Policy" });
  const support = page.getByRole("link", { name: "Support" });
  const workspace = page.url();
  const docs =
    "https://github.com/kishanmarisam-ctrl/OpenMirrorLink/blob/main/";
  assert.deepEqual(await page.evaluate(() => globalThis.opened), []);
  assert.equal(await privacy.getAttribute("href"), docs + "PRIVACY.md");
  assert.equal(await support.getAttribute("href"), docs + "SUPPORT.md");
  await privacy.click();
  await support.focus();
  await page.keyboard.press("Enter");
  assert.deepEqual(await page.evaluate(() => globalThis.opened), [
    "privacy",
    "support",
  ]);
  assert.equal(page.url(), workspace);
  assert.equal(page.context().pages().length, 1);
  await page.getByRole("combobox").selectOption("high");
  await page.keyboard.press("Escape");
  await page.getByTitle("Disconnect", { exact: true }).click();
  await page.getByText("Connect your first device").waitFor();
  const creator = page.getByRole("button", { name: "Creator mode" });
  await creator.click();
  await page.getByTitle("Stream settings").click();
  await privacy.waitFor({ state: "visible" });
  await page.evaluate(() => {
    globalThis.failOpen = true;
  });
  await support.click();
  await page.getByText(/Could not open the default browser/).waitFor();
  assert.equal(page.url(), workspace);
  await page.keyboard.press("Escape");
  await page.getByText("Test phone").click();
  await first.waitFor({ state: "visible" });
  await page.getByText("AirPlay receiver").click();
  await page.getByText("Start receiver").click();
  await second.waitFor({ state: "visible" });
  assert.deepEqual(
    await page.evaluate(() =>
      [...globalThis.feeds.values()].map((f) => f.quality),
    ),
    ["creator", "creator"],
  );
  assert.equal(await page.getByTitle("Bluetooth pointer").count(), 0);
  assert.equal(await page.getByTitle("Rotate device").count(), 0);
  await page.evaluate(() => {
    globalThis.actions = [];
  });
  await first.click();
  await page.keyboard.press("a");
  await second.click();
  await page.keyboard.press("b");
  assert.equal(
    await page.evaluate(
      () => globalThis.actions.filter((i) => i.type !== "release").length,
    ),
    0,
  );
  await page.evaluate(() => {
    globalThis.previewTimer = globalThis.setInterval(
      () => globalThis.feeds.get("ios").send(),
      150,
    );
  });
  await page
    .locator(".panel")
    .first()
    .getByText("No new frames", { exact: false })
    .waitFor();
  assert.equal(await page.locator(".stalled").count(), 1);
  await page.evaluate(() => {
    globalThis.clearInterval(globalThis.previewTimer);
    globalThis.feeds.get("test-android").send();
  });
  await page.locator(".stalled").waitFor({ state: "hidden" });
  await page.getByTitle("Disconnect", { exact: true }).last().click();
  await page.getByTitle("Disconnect", { exact: true }).click();
  await creator.click();
  assert.equal(await creator.getAttribute("aria-pressed"), "false");
  assert.deepEqual(errors, []);
  console.log(
    "PASS: two real H.264 decoders, click, key, scroll, input isolation, screenshot, recording, close during save, live crop, dual creator previews, stalled feed recovery, theme, settings, privacy and support links, disconnect",
  );
} finally {
  await browser.close();
}

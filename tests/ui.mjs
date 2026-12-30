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
      w.streams = [];
      w.emit = emit;
      w.mirror = {
        diagnostics: async () => ["AirPlay listening"],
        networks: async () => [{ name: "Wi-Fi", address: "192.168.1.21" }],
        castResponse: async (g, request, allow) => {
          if (request !== 77 || !allow)
            throw Error("expected explicit consent");
          const source = globalThis.document.createElement("canvas");
          source.width = 144;
          source.height = 256;
          const ctx = source.getContext("2d");
          ctx.fillStyle = "#00dd55";
          ctx.fillRect(0, 0, 144, 256);
          const blob = await new Promise((resolve) =>
            source.toBlob(resolve, "image/jpeg"),
          );
          const data = new Uint8Array(await blob.arrayBuffer());
          emit("status", {
            id: "@cast",
            generation: g,
            mode: "Mirroring",
            detail: "Miracast",
          });
          emit("frame", {
            id: "@cast",
            generation: g,
            time: Date.now(),
            bytes: data,
            key: true,
          });
        },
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
          if (id === "@cast") {
            emit("status", {
              id,
              generation: g,
              mode: "Disconnected",
              detail: "Allow screen sharing?",
              request: 77,
            });
            return;
          }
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
          w.feeds.set(id, { quality, send, g });
          send();
        },
        stop: async (id) => {
          w.feeds.delete(id);
        },
        select: () => {},
        input: (id, g, e) => w.actions.push({ id, g, ...e }),
        save: async (ext, b) => {
          w.captures.push([ext, b.length]);
          if (ext === "webm") w.lastClip = b;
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
  await page.getByLabel("Receiver network").selectOption("192.168.1.21");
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
  if (process.env.PANEL_CAPTURE)
    await page.screenshot({ path: process.env.PANEL_CAPTURE });
  const android = page.locator(".panel").first();
  const ios = page.locator(".panel").nth(1);
  const angle = (holder, name) =>
    holder.getByRole("button", { name, exact: true });
  const size = (c) => c.evaluate((el) => [el.width, el.height]);
  await angle(android, "90°").click();
  assert.deepEqual(await size(first), [180, 320]);
  assert.deepEqual(await size(second), [320, 180]);
  await angle(android, "Fill").click();
  const box = await first.boundingBox();
  await first.click({ position: { x: box.width * 0.25, y: box.height * 0.5 } });
  const touch = await page.evaluate(() =>
    globalThis.actions.find((i) => i.type === "down"),
  );
  assert.ok(
    Math.abs(touch.y - 0.75) < 0.012 && Math.abs(touch.x - 0.5) < 0.012,
  );
  await angle(android, "Fit").click();
  await angle(ios, "270°").click();
  assert.deepEqual(await size(second), [180, 320]);
  await angle(ios, "Auto").click();
  await android.getByTitle("Full screen").click();
  await page.waitForFunction(() => !!globalThis.document.fullscreenElement);
  await android.getByTitle("Full screen").click();
  await page.waitForFunction(() => !globalThis.document.fullscreenElement);
  await angle(android, "0°").click();
  await page.evaluate(() => {
    globalThis.actions = [];
  });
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
  await angle(android, "90°").click();
  const sendFrames = async (id) =>
    page.evaluate(async (id) => {
      for (let i = 0; i < 12; i++) {
        globalThis.feeds.get(id).send();
        await new Promise((r) => globalThis.requestAnimationFrame(r));
      }
    }, id);
  const clipSize = () =>
    page.evaluate(async () => {
      const video = globalThis.document.createElement("video");
      const url = globalThis.URL.createObjectURL(
        new globalThis.Blob([globalThis.lastClip], { type: "video/webm" }),
      );
      try {
        await new Promise((resolve, reject) => {
          video.onloadedmetadata = resolve;
          video.onerror = reject;
          video.src = url;
        });
        return [video.videoWidth, video.videoHeight];
      } finally {
        globalThis.URL.revokeObjectURL(url);
      }
    });
  await page.getByTitle("Record video").first().click();
  await sendFrames("test-android");
  await page.getByTitle("Stop recording").click();
  await page.waitForFunction(() => globalThis.captures.length === 2);
  const clip = await page.evaluate(() => globalThis.captures[1]);
  assert.equal(clip[0], "webm");
  assert.ok(clip[1] > 100);
  assert.deepEqual(await clipSize(), [320, 180]);
  await android.getByLabel("Record with preview rotation").check();
  await android.getByTitle("Record video").click();
  await angle(android, "180°").click();
  await sendFrames("test-android");
  await android.getByTitle("Stop recording").click();
  await page.waitForFunction(() => globalThis.captures.length === 3);
  assert.deepEqual(await clipSize(), [180, 320]);
  await page.evaluate(() => {
    globalThis.captures.pop();
  });
  await angle(android, "Auto").click();
  await page.evaluate(() => {
    globalThis.emit("status", {
      id: "ios",
      generation: globalThis.feeds.get("ios").g + 1,
      mode: "Disconnected",
      detail: "UxPlay stopped (exit 7)",
    });
  });
  await ios.getByText("Retry").click();
  await second.waitFor({ state: "visible" });
  assert.deepEqual(await size(first), [320, 180]);
  assert.equal(page.context().pages().length, 1);
  // A close request must stop the recorder and protect the asynchronous
  // write even when its panel has already gone away.
  await page.evaluate(() => {
    globalThis.delaySave = true;
  });
  await page.getByTitle("Record video").last().click();
  await sendFrames("ios");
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
  await angle(android, "270°").click();
  assert.deepEqual(await size(first), [180, 320]);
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
  await page.getByRole("button", { name: "Add device" }).click();
  const wizard = page.getByRole("dialog");
  await wizard.getByText("Smart View", { exact: true }).waitFor();
  await wizard.getByRole("button", { name: "Start Screen Cast" }).click();
  await page.getByRole("button", { name: "Allow", exact: true }).click();
  const cast = page.getByLabel("Android Screen Cast screen");
  await cast.waitFor({ state: "visible" });
  assert.deepEqual(await size(cast), [144, 256]);
  await angle(android, "90°").click();
  assert.deepEqual(await size(cast), [256, 144]);
  await page.evaluate(() => {
    globalThis.actions = [];
  });
  await cast.click();
  await page.keyboard.press("x");
  assert.deepEqual(await page.evaluate(() => globalThis.actions), []);
  assert.equal(page.context().pages().length, 1);
  await page.getByTitle("Disconnect", { exact: true }).click();
  await page.getByRole("button", { name: "USB cable Android" }).click();
  await wizard.getByRole("button", { name: /Android Wi-Fi/ }).click();
  await wizard.getByText(/enable Wireless debugging/).waitFor();
  await page.keyboard.press("Escape");
  assert.deepEqual(errors, []);
  console.log(
    "PASS H.264 and JPEG panels, per-panel rotation, Fill coordinates, fullscreen, source and rotated WebM, crash/retry, input isolation, Creator, captures, settings and cleanup",
  );
} finally {
  await browser.close();
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { readFileSync } from "node:fs";
import {
  mapPoint,
  validInput,
  type Frame,
  type Input,
  type Status,
} from "../src/shared/model";
import { AndroidControl, ScrcpyStream } from "../src/main/protocol";
import { devices, localAddress } from "../src/main/android";
import { H264Rtp } from "../src/main/airplay";
import { RelativeMouse, usage } from "../src/main/hid";
import { Sessions, type Sink } from "../src/main/sessions";
import { avcCodec } from "../src/ui/video";
test("authorized, offline, wireless and unauthorized discovery", () => {
  const found = devices(
    "List of devices attached\nA1 device product:a model:Pixel_8 transport_id:1\n192.168.0.1:39393 offline\nadb-2._adb-tls-connect._tcp unauthorized\n-bad device\n",
  );
  assert.deepEqual(
    found.map((d) => d.state),
    ["device", "offline", "unauthorized"],
  );
  assert.equal(found[0].name, "Pixel 8");
});
test("only private network endpoints and well-formed inputs", () => {
  for (const addr of ["10.0.0.7:1", "192.168.9.20:5555", "172.31.2.1:65535"])
    assert.ok(localAddress(addr));
  for (const addr of [
    "1.1.1.1:5",
    "10.2.3.4:65536",
    "10.0.0.3:0",
    "10.0.1.1:5555:1",
    "10.0.0.2:42 && cmd",
    "localhost:5555",
  ])
    assert.ok(!localAddress(addr));
  assert.equal(validInput({ type: "scroll", wheel: NaN, x: 0, y: 0 }), false);
  assert.equal(validInput({ type: "key", key: "__proto__" }), false);
  assert.equal(validInput({ type: "down", x: Infinity, y: 0 }), false);
});
test("letterboxing, clipped drags and all rotations", () => {
  const box = { left: 21, top: 30, width: 800, height: 800 };
  assert.equal(mapPoint(30, 30, box, 500, 1000), null);
  assert.deepEqual(mapPoint(21, 30, box, 500, 1000, 0, true), { x: 0, y: 0 });
  assert.deepEqual(mapPoint(421, 430, box, 500, 1000), { x: 0.5, y: 0.5 });
  for (const [i, [x, y]] of [
    [0, 0],
    [0, 1],
    [1, 1],
    [1, 0],
  ].entries())
    assert.deepEqual(
      mapPoint(i % 2 ? 21 : 221, i % 2 ? 230 : 30, box, 500, 1000, i),
      { x, y },
    );
});
test("persistent control encodes coordinates, held pointer, wheel and key lifecycles", () => {
  const writes: Buffer[] = [];
  const c = new AndroidControl((b) => writes.push(b));
  c.resize(1080, 1920);
  c.input({ type: "move", x: 0, y: 0 });
  assert.equal(writes.length, 0);
  c.input({ type: "down", x: 1, y: 1 });
  c.input({ type: "move", x: 0.5, y: 0.5 });
  c.resize(1920, 1080);
  assert.deepEqual(
    writes.map((b) => b[1]),
    [0, 2, 1],
  );
  assert.deepEqual(
    [
      writes[0].readUInt32BE(10),
      writes[0].readUInt32BE(14),
      writes[2].readUInt16BE(18),
    ],
    [1079, 1919, 1080],
  );
  c.input({ type: "scroll", wheel: -1, x: 1, y: 0 });
  assert.equal(writes[3].readInt16BE(15), -2048);
  c.input({ type: "key", key: "Home" });
  assert.equal(writes[4].readUInt32BE(16), 3);
  c.input({ type: "key", key: "é" });
  assert.equal(writes[5].readUInt32BE(1), 2);
  c.input({ type: "rotate" });
  assert.equal(writes[6][0], 11);
});
function packet(flags: number, bytes: number[]) {
  const b = Buffer.alloc(12);
  b[0] = flags;
  b.writeUInt32BE(bytes.length, 8);
  return Buffer.concat([b, Buffer.from(bytes)]);
}
test("scrcpy stream handles split TCP headers, codec config, session changes and invalid sizes", () => {
  const events: unknown[] = [];
  const parser = new ScrcpyStream(
    (w, h) => events.push([w, h]),
    (b, k) => events.push([b.toString("hex"), k]),
  );
  const size = Buffer.alloc(12);
  size[0] = 128;
  size.writeUInt32BE(360, 4);
  size.writeUInt32BE(720, 8);
  const rotated = Buffer.from(size);
  rotated.writeUInt32BE(720, 4);
  rotated.writeUInt32BE(360, 8);
  const data = Buffer.concat([
    Buffer.from("h264"),
    size,
    packet(64, [1, 2]),
    packet(32, [3]),
    packet(0, [4]),
    rotated,
  ]);
  for (const n of data) parser.feed(Buffer.from([n]));
  assert.deepEqual(events, [
    [360, 720],
    ["010203", true],
    ["04", false],
    [720, 360],
  ]);
  const bad = Buffer.alloc(12);
  bad.writeUInt32BE(17000000, 8);
  assert.throws(() => parser.feed(bad));
});
test("AirPlay RTP assembles STAP-A, fragmented IDR and recovers after sequence loss", () => {
  const frames: string[] = [];
  const rtp = new H264Rtp((b) => frames.push(b.toString("hex")));
  const send = (seq: number, b: number[], mark = false) => {
    const hdr = Buffer.alloc(12);
    hdr[0] = 128;
    hdr[1] = 96 + (mark ? 128 : 0);
    hdr.writeUInt16BE(seq, 2);
    rtp.feed(Buffer.concat([hdr, Buffer.from(b)]));
  };
  send(65534, [24, 0, 2, 103, 1, 0, 2, 104, 2]);
  send(65535, [124, 133, 55]);
  send(0, [124, 69, 66], true);
  assert.equal(frames[0], "00000001670100000001680200000001653742");
  send(2, [65, 1], true);
  assert.equal(frames.length, 1);
  send(3, [101, 9], true);
  send(4, [65, 1], true);
  assert.equal(frames.length, 3);
});
test("USB HID bounded travel, no cumulative rounding, button safety and keyboard reports", () => {
  const lines: string[] = [];
  const m = new RelativeMouse((s) => lines.push(s), { x: 321, y: 721 });
  m.input({ type: "down", x: 0, y: 0 });
  lines.length = 0;
  for (let i = 1; i <= 60; i++) m.input({ type: "move", x: i / 60, y: i / 60 });
  m.input({ type: "release" });
  const reports = lines.map((s) => s.split(" ").slice(1).map(Number));
  assert.ok(reports.flat().every((v) => Math.abs(v) <= 127));
  assert.deepEqual(
    [0, 1].map((i) => reports.reduce((sum, row) => sum + row[i], 0)),
    [321, 721],
  );
  assert.equal(lines.at(-1), "M 0 0 0 0");
  assert.deepEqual(usage("A"), [4, 2]);
  assert.deepEqual(usage("!"), [30, 2]);
  assert.deepEqual(usage("/"), [56, 0]);
  assert.deepEqual(usage("Enter"), [40, 0]);
});
test("simultaneous sessions isolate input, release on switch and reject old callbacks after retry", async () => {
  const logs: Record<string, Input[]> = { a: [], ios: [] },
    open: Record<string, Sink> = {};
  const states: Status[] = [],
    video: Frame[] = [];
  const s = new Sessions(
    (id, _q, sink) => {
      open[id] = sink;
      return { input: (i) => logs[id].push(i), close: () => {} };
    },
    (v) => states.push(v),
    (v) => video.push(v),
    1,
  );
  for (const id of ["a", "ios"]) {
    await s.start(id, "high");
    open[id].status(id === "a" ? "Direct Control" : "Mirroring", "");
    open[id].frame(Buffer.of(0), true);
  }
  const old = open.a,
    gen = video[0].generation;
  s.select("a");
  s.input("a", gen, { type: "down", x: 1, y: 1 });
  s.input("ios", video[1].generation, { type: "key", key: "A" });
  s.select("ios");
  s.input("a", gen, { type: "key", key: "a" });
  s.input("ios", video[1].generation, { type: "key", key: "A" });
  assert.equal(logs.ios.length, 0);
  assert.deepEqual(
    logs.a.map((i) => i.type),
    ["down", "release"],
  );
  open.ios.status("Pointer Control", "");
  s.input("ios", video[1].generation, { type: "key", key: "A" });
  assert.equal(logs.ios.length, 1);
  old.restart("unplugged");
  await wait(15);
  assert.notEqual(open.a, old);
  old.frame(Buffer.of(2), true);
  assert.equal(video.length, 2);
  open.a.status("Direct Control", "");
  open.a.frame(Buffer.of(3), true);
  s.select("a");
  s.input("a", gen, { type: "key", key: "b" });
  assert.equal(logs.a.at(-1)?.type, "release");
  s.input("a", video[2].generation, { type: "key", key: "c" });
  assert.equal(logs.a.at(-1)?.type, "key");
  s.close();
  assert.ok(states.length >= 6);
});
test("recognizes real Annex B SPS", () =>
  assert.match(avcCodec(readFileSync("tests/frame.h264")), /^avc1\.42/i));

test("closing or replacing a panel cancels pending Android discovery", async () => {
  const opened: string[] = [];
  const sessions = new Sessions(
    (id, quality) => {
      opened.push(id + ":" + quality);
      return { input() {}, close() {} };
    },
    () => {},
    () => {},
  );
  const check = async () => true;
  const closed = sessions.start("a", "balanced", check);
  sessions.stop("a");
  const replaced = sessions.start("b", "economy", check);
  const replacement = sessions.start("b", "high");
  const pending = sessions.start("c", "balanced", check);
  sessions.close();

  await Promise.all([closed, replaced, replacement, pending]);
  await assert.rejects(
    sessions.start("d", "high", async () => false),
    /Authorize/,
  );
  assert.deepEqual(opened, ["b:high"]);
});

test("only a live AirPlay generation can accept a pending HID attachment", async () => {
  let current!: Sink;
  const sessions = new Sessions(
    (_id, _q, sink) => {
      current = sink;
      return { input() {}, close() {} };
    },
    () => {},
    () => {},
  );
  await sessions.start("ios", "balanced");
  current.status("Mirroring", "");
  assert.equal(sessions.inputGeneration("ios"), undefined);
  current.frame(Buffer.of(1), true);
  const generation = sessions.inputGeneration("ios");
  assert.ok(generation);
  current.status("Disconnected", "");
  assert.equal(sessions.inputGeneration("ios"), undefined);
  current.status("Mirroring", "");
  current.frame(Buffer.of(2), true);
  assert.notEqual(sessions.inputGeneration("ios"), generation);
  sessions.close();
  assert.equal(sessions.inputGeneration("ios"), undefined);
});

test("creator sessions keep both previews live while blocking Android and iOS input", async () => {
  const feeds = new Map<string, Sink>();
  const video: Frame[] = [],
    states: Status[] = [],
    input: Input[] = [];
  const sessions = new Sessions(
    (id, q, sink) => {
      assert.equal(q, "creator");
      feeds.set(id, sink);
      return { input: (i) => input.push(i), close() {} };
    },
    (s) => states.push(s),
    (f) => video.push(f),
  );
  for (const id of ["phone", "ios"]) {
    await sessions.start(id, "creator");
    const sink = feeds.get(id)!;
    sink.status(id === "ios" ? "Pointer Control" : "Direct Control", "");
    sink.frame(Buffer.of(1), true);
    assert.equal(states.at(-1)?.mode, "Mirroring");
    assert.equal(sessions.inputGeneration(id), undefined);
    sessions.select(id);
    sessions.input(id, video.at(-1)!.generation, { type: "down", x: 0, y: 0 });
  }
  feeds.get("phone")!.frame(Buffer.of(2), false);
  feeds.get("ios")!.frame(Buffer.of(2), false);
  assert.deepEqual(
    video.map((f) => f.id),
    ["phone", "ios", "phone", "ios"],
  );
  assert.ok(input.every((i) => i.type === "release"));
  sessions.close();
});

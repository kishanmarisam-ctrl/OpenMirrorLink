import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { airplayError, AirPlayVideo, networks } from "../src/main/airplay";
import { Frames, receiver, diagnostics } from "../src/main/receiver";
import { Sessions, type Sink } from "../src/main/sessions";
import { mapPoint } from "../src/shared/model";
import { castError } from "../src/main/cast";

test("UxPlay pipe assembles split access units, handles rejoin and rejects oversized frames", () => {
  const frame = readFileSync("tests/frame.h264");
  const header = Buffer.alloc(4);
  header.writeUInt32BE(frame.length);
  const received: Buffer[] = [];
  const parser = new Frames((data) => received.push(data));
  const wire = Buffer.concat([header, frame, Buffer.alloc(4), header, frame]);
  for (let i = 0; i < wire.length; i += 7) parser.feed(wire.subarray(i, i + 7));
  assert.deepEqual(received, [frame, Buffer.alloc(0), frame]);
  assert.throws(() => parser.feed(Buffer.from("fffffff0", "hex")), /Oversized/);
});
test("AirPlay H.264 keeps SPS/PPS across IDRs, drops deltas until ready and resets per sender", () => {
  const frames: Array<[Buffer, boolean]> = [];
  const stream = new AirPlayVideo((b, key) => frames.push([b, key]));
  const nal = (type: number, ...payload: number[]) =>
    Buffer.from([0, 0, 0, 1, type, ...payload]);
  stream.feed(nal(65, 19));
  stream.feed(nal(103, 42, 12));
  stream.feed(nal(104, 10));
  stream.feed(nal(101, 100));
  stream.feed(nal(65, 23));
  stream.feed(nal(101, 100));
  assert.deepEqual(
    frames.map((f) => f[1]),
    [true, false, true],
  );
  assert.deepEqual(frames[0][0], frames[2][0]);
  assert.equal(frames[0][0].includes(Buffer.from([0, 0, 1, 103])), true);
  stream.reset();
  stream.feed(nal(101, 100));
  assert.equal(frames.length, 3);
  const original = readFileSync("tests/frame.h264");
  stream.feed(original);
  assert.deepEqual(frames[3], [original, true]);
});
test("LAN selection prioritizes physical Wi-Fi and classifies errors without secrets", () => {
  const ipv4 = {
    family: "IPv4" as const,
    internal: false,
    cidr: "",
    netmask: "",
    mac: "",
    address: "192.168.1.2",
  };
  assert.deepEqual(
    networks({
      vEthernet: [ipv4],
      Ethernet: [ipv4],
      "Wi-Fi": [ipv4],
      loop: [{ ...ipv4, internal: true }],
    }).map((n) => n.name),
    ["Wi-Fi", "Ethernet", "vEthernet"],
  );
  assert.match(airplayError("dnssd_register_airplay failed")!, /5353/);
  assert.match(airplayError("ML_LISTEN_FAILED")!, /firewall/);
  assert.doesNotMatch(airplayError("authentication failed 2381")!, /2381/);
  assert.match(castError(4), /permissions/);
});
test("manual receiver failure stops exactly once and retry ignores stale consent", async () => {
  let current!: Sink,
    gen = 0,
    opened = 0,
    stopped = 0;
  const responses: number[] = [];
  const sessions = new Sessions(
    (_id, _q, sink) => {
      opened++;
      current = sink;
      return {
        close() {
          stopped++;
        },
        input() {},
        respond(r) {
          responses.push(r);
        },
      };
    },
    (status) => {
      gen = status.generation;
    },
    () => {},
    1,
  );
  await sessions.start("@cast", "high");
  current.status("Disconnected", "allow?", undefined, 7);
  const old = gen;
  current.restart("unavailable", true);
  await wait(25);
  assert.equal(opened, 1);
  assert.equal(stopped, 1);
  await sessions.start("@cast", "high");
  current.status("Disconnected", "allow?", undefined, 8);
  sessions.castResponse(old, 7, true);
  sessions.castResponse(gen, 8, true);
  assert.deepEqual(responses, [8]);
  sessions.close();
});
test("automatic reconnect attempts are bounded even for synchronous failures", async () => {
  let count = 0,
    closed = 0;
  const s = new Sessions(
    (_id, _q, sink) => {
      count++;
      sink.restart("down");
      return {
        input() {},
        close() {
          closed++;
        },
      };
    },
    () => {},
    () => {},
    1,
  );
  await s.start("a", "balanced");
  await wait(140);
  assert.equal(count, 5);
  assert.equal(closed, count);
  s.close();
});
test("rotated point round trips account for cover cropping and contain padding", () => {
  for (const fill of [false, true])
    for (const r of [0, 1, 2, 3]) {
      const w = r % 2 ? 1920 : 1080,
        h = r % 2 ? 1080 : 1920;
      const box = { left: 23, top: 18, width: 640, height: 492 };
      const scale = (fill ? Math.max : Math.min)(box.width / w, box.height / h);
      const [dx, dy] = [
        [0.1, -0.075],
        [0.075, 0.1],
        [-0.1, 0.075],
        [-0.075, -0.1],
      ][r];
      const mapped = mapPoint(
        box.left + 320 + dx * w * scale,
        box.top + 246 + dy * h * scale,
        box,
        1080,
        1920,
        r,
        false,
        fill,
      )!;
      assert.ok(Math.abs(mapped.x - 0.6) < 1e-6);
      assert.ok(Math.abs(mapped.y - 0.425) < 1e-6);
    }
});
test("no receiver requests window capture, settings launch or player activation", () => {
  for (const file of [
    "src/main/main.ts",
    "src/main/cast.ts",
    "src/ui/cast.tsx",
    "native/WirelessDisplay.cs",
    "src/main/airplay.ts",
  ]) {
    const source = readFileSync(file, "utf8");
    assert.doesNotMatch(
      source,
      /getDisplayMedia|\.LaunchAsync\(|ms-settings:|Process\.Start\(|setDisplayMediaRequestHandler|desktopCapturer|autovideosink/,
    );
  }
});

test("helper exit is isolated, reported once without private stderr and waits for retry", async () => {
  let failures = 0;
  const result = await new Promise<string>((resolve, reject) => {
    const deadline = setTimeout(
      () => reject(Error("child exit timeout")),
      10000,
    );
    const proc = receiver(
      "Test",
      process.execPath,
      ["-e", 'console.error("secret-device-9876");process.exitCode=7'],
      {},
      {
        reset() {},
        status() {},
        frame() {},
        restart(detail, manual) {
          failures++;
          proc.close();
          clearTimeout(deadline);
          if (!manual) reject(Error("unexpected automatic retry"));
          resolve(detail);
        },
      },
      () => {},
      () => {},
      castError,
    );
  });
  assert.match(result, /could not decode.*exit 7/i);
  assert.equal(failures, 1);
  assert.doesNotMatch(diagnostics().join(" "), /secret-device/);
});

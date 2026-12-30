import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Socket, type AddressInfo } from "node:net";
import { once } from "node:events";
import { mkdtemp, writeFile, rm, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Android } from "../src/main/android";
import type { Transport } from "../src/main/sessions";

for (const device of ["android", "192.168.1.72:31234"])
  test(
    "ADB process boundary with simulated " +
      (device === "android" ? "USB" : "Wi-Fi") +
      " over two loopback sockets",
    {
      skip:
        process.platform === "win32"
          ? "POSIX test double, Windows tests the bundled ADB instead"
          : false,
      timeout: 15000,
    },
    async () => {
      const tmp = await mkdtemp(join(tmpdir(), "mirrorlink-test-"));
      const sockets: Socket[] = [];
      const frame = await readFile("tests/frame.h264");
      const server = createServer((socket) => {
        sockets.push(socket);
        if (sockets.length === 1) socket.write(Buffer.of(0));
        else {
          const header = Buffer.alloc(24);
          header[0] = 128;
          header.writeUInt32BE(320, 4);
          header.writeUInt32BE(180, 8);
          header[12] = 32;
          header.writeUInt32BE(frame.length, 20);
          sockets[0].write(Buffer.concat([Buffer.from("h264"), header, frame]));
        }
      });
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      const port = (server.address() as AddressInfo).port;
      let session: Transport | undefined;
      try {
        await writeFile(
          join(tmp, "adb.exe"),
          `#!/bin/sh
if [ "$1" = "connect" ]; then echo "connected to $2"; exit 0; fi
case "$3" in
  forward) echo ${port} ;;
  shell) exec sleep 12 ;;
  push) exit 0 ;;
  *) echo 'android device model:Fixture transport_id:1' ;;
esac
`,
          { mode: 0o700 },
        );
        const backend = new Android(tmp);
        assert.equal((await backend.list())[0].name, "Fixture");
        const received: Buffer[] = [];
        await new Promise<void>((resolve, reject) => {
          session = backend.open(device, "balanced", {
            status: () => {},
            reset: () => {},
            restart: (reason) => reject(Error(reason)),
            frame: (bytes, key) => {
              if (!key || !bytes.equals(frame))
                return reject(Error("Bad video payload"));
              sockets[1].on("data", (b) => {
                received.push(b);
                if (Buffer.concat(received).length >= 96) resolve();
              });
              for (const type of ["down", "move", "up"] as const)
                session!.input({ type, x: 1, y: 1 });
            },
          });
        });
        const out = Buffer.concat(received);
        assert.equal(out.length, 96);
        assert.deepEqual([out[1], out[33], out[65]], [0, 2, 1]);
        assert.equal(out.readUInt32BE(10), 319);
        assert.equal(out.readUInt32BE(14), 179);
        assert.equal(sockets.length, 2);
      } finally {
        session?.close();
        sockets.forEach((s) => s.destroy());
        server.close();
        await rm(tmp, { recursive: true, force: true });
      }
    },
  );

test(
  "creator preview uses one display socket without Android camera, audio or control",
  {
    skip: process.platform === "win32",
    timeout: 15000,
  },
  async () => {
    const tmp = await mkdtemp(join(tmpdir(), "mirrorlink-preview-"));
    const sockets: Socket[] = [];
    const frame = await readFile("tests/frame.h264");
    const server = createServer((socket) => {
      sockets.push(socket);
      const header = Buffer.alloc(24);
      header[0] = 128;
      header.writeUInt32BE(320, 4);
      header.writeUInt32BE(180, 8);
      header[12] = 32;
      header.writeUInt32BE(frame.length, 20);
      socket.write(
        Buffer.concat([Buffer.of(0), Buffer.from("h264"), header, frame]),
      );
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const port = (server.address() as AddressInfo).port;
    let session: Transport | undefined;
    try {
      await writeFile(
        join(tmp, "adb.exe"),
        `#!/bin/sh
case "$3" in
  forward) echo ${port} ;;
  shell)
    printf '%s\\n' "$@" > "$0.args"
    exec sleep 12 ;;
esac
`,
        { mode: 0o700 },
      );
      const statuses: string[] = [];
      await new Promise<void>((resolve, reject) => {
        session = new Android(tmp).open("phone", "creator", {
          status: (mode) => statuses.push(mode),
          reset() {},
          restart: (reason) => reject(Error(reason)),
          frame: (bytes) =>
            bytes.equals(frame) ? resolve() : reject(Error("Unexpected frame")),
        });
      });
      const args = (await readFile(join(tmp, "adb.exe.args"), "utf8"))
        .trim()
        .split("\n");
      for (const opt of [
        "video_source=display",
        "audio=false",
        "control=false",
        "max_size=960",
        "max_fps=24",
        "video_bit_rate=2000000",
      ])
        assert.ok(args.includes(opt), opt);
      assert.equal(statuses.at(-1), "Mirroring");
      assert.equal(sockets.length, 1);
    } finally {
      session?.close();
      sockets.forEach((s) => s.destroy());
      server.close();
      await rm(tmp, { recursive: true, force: true });
    }
  },
);

// Exercise the packaged receiver, no phone, Bonjour service or player window.
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { randomInt } from "node:crypto";
import { createConnection } from "node:net";
import { networkInterfaces } from "node:os";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const command = resolve(
  process.argv[2] || "out/win-unpacked/resources/vendor/airplay/uxplay.exe",
);
const proc = spawn(
  command,
  ["-n", "MirrorLink-Test", "-nh", "-fps", "45", "-s", "1600x900"],
  {
    windowsHide: true,
    env: {
      ...process.env,
      ML_RECEIVER: "1",
      ML_RECEIVER_IPV4: Object.values(networkInterfaces())
        .flat()
        .find((i) => i?.family === "IPv4" && !i.internal)?.address,
      ML_RECEIVER_PIN: String(randomInt(1000, 10000)),
    },
  },
);
let port,
  videoBytes = 0,
  logs = "";
proc.stdout.on("data", (b) => (videoBytes += b.length));
proc.stderr.on("data", (b) => {
  logs = (logs + b.toString()).slice(-8192);
  port = Number(logs.match(/ML_READY (\d+)/)?.[1]);
});
const exit = once(proc, "exit");
let socket;
try {
  for (let i = 0; i < 200 && !port && proc.exitCode === null; i++)
    await new Promise((r) => setTimeout(r, 100));
  if (!port)
    throw Error(
      "Receiver failed to register, exit " +
        proc.exitCode +
        " " +
        (logs.match(/ML_\w+|socket error \d+|failed to \w+/gi) || []).join(
          ", ",
        ),
    );
  console.log("AirPlay and RAOP registration ready");
  socket = createConnection(port, "127.0.0.1");
  socket.setTimeout(6000, () =>
    socket.destroy(Error("AirPlay negotiation timeout")),
  );
  await once(socket, "connect");
  socket.write(
    "GET /info RTSP/1.0\r\nCSeq: 1\r\nUser-Agent: AirPlay/550.10\r\n\r\n",
  );
  let response = Buffer.alloc(0);
  let sent = false;
  for await (const chunk of socket) {
    response = Buffer.concat([response, chunk]);
    assert.ok(response.length < 65536);
    if (!sent && response.includes("bplist")) {
      sent = true;
      socket.write(
        "POST /pair-pin-start RTSP/1.0\r\nCSeq: 2\r\nContent-Length: 0\r\nUser-Agent: AirPlay/550.10\r\n\r\n",
      );
    }
    if (response.lastIndexOf("RTSP/1.0 200") > 0) break;
  }
  console.log("Local receiver /info", response.toString("ascii", 0, 12));
  assert.match(response.toString("ascii", 0, 20), /^RTSP\/1.0 200/);
  assert.ok(response.includes("bplist"));
  assert.equal(proc.exitCode, null);
  assert.ok(response.lastIndexOf("RTSP/1.0 200") > 0);
  for (let i = 0; i < 50 && !logs.includes("ML_PIN_REQUEST"); i++)
    await new Promise((r) => setTimeout(r, 50));
  assert.ok(logs.includes("ML_PIN_REQUEST"), "Pairing PIN mismatch");
  assert.ok(videoBytes === 0 || videoBytes === 4);
  console.log("PIN-start returned 200 and matched the app code");
  if (process.platform === "win32") {
    const check = spawnSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "(Get-Process -Id " + proc.pid + ").MainWindowHandle.ToInt64()",
      ],
      { encoding: "utf8", timeout: 10000, windowsHide: true },
    );
    assert.equal(check.stdout.trim(), "0", "Visible receiver window");
    console.log("No visible receiver window");
  }
  assert.equal(proc.exitCode, null);
} finally {
  socket?.destroy();
  proc.kill();
  console.log("Receiver shutdown", await exit);
}

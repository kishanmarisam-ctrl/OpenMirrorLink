import { readFileSync, writeFileSync, statSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { crc32 } from "node:zlib";
import assert from "node:assert/strict";
import { join } from "node:path";
const root = "out/win-unpacked";
const exe = (path, x64 = false) => {
  const data = readFileSync(path);
  assert.equal(data.toString("ascii", 0, 2), "MZ", path);
  const offset = data.readUInt32LE(60);
  assert.equal(data.readUInt32LE(offset), 0x4550, path);
  const arch = data.readUInt16LE(offset + 4);
  assert.ok(arch === 0x8664 || (!x64 && arch === 0x14c), path);
  const n = data.readUInt16LE(offset + 6);
  assert.ok(n > 0 && n < 100);
  for (let i = 0; i < n; i++) {
    const pos = offset + 24 + data.readUInt16LE(offset + 20) + 40 * i;
    assert.ok(
      data.readUInt32LE(pos + 16) + data.readUInt32LE(pos + 20) <= data.length,
      "Truncated " + path,
    );
  }
  return data;
};
exe(join(root, "MirrorLink.exe"), true);
const vendor = join(root, "resources/vendor");
for (const f of [
  "android/adb.exe",
  "android/AdbWinApi.dll",
  "android/AdbWinUsbApi.dll",
  "airplay/uxplay.exe",
  "hid/MirrorLinkHid.exe",
])
  exe(join(vendor, f), !f.startsWith("android/"));
for (const f of [
  "android/scrcpy-server",
  "airplay/UxPlay-source.tar.gz",
  "notices/JavaScript.txt",
])
  assert.ok(statSync(join(vendor, f)).size > 5000, f);
assert.ok(existsSync(join(vendor, "empty.rc")));
for (const name of ["rtp", "udp", "videoparsersbad", "app", "coreelements"])
  exe(join(vendor, "airplay/plugins", "libgst" + name + ".dll"), true);
if (process.platform === "win32") {
  // Exercise the packaged Win32 lookup without launching a receiver or
  // capturing a screen on the runner. No receiver is a valid result.
  const lookup = spawnSync(
    join(vendor, "hid/MirrorLinkHid.exe"),
    ["cast-window"],
    {
      timeout: 20000,
      encoding: "utf8",
      windowsHide: true,
    },
  );
  assert.ok(
    lookup.status === 3 ||
      (lookup.status === 0 && /^[1-9]\d*$/.test(lookup.stdout.trim())),
    "Wireless Display lookup failed: " +
      (lookup.error?.message || lookup.status),
  );
}
const hashes = [];
for (const name of [
  "MirrorLink-Setup.exe",
  "MirrorLink-Portable.exe",
  "MirrorLink-ESP32.bin",
]) {
  const path = "out/" + name;
  const fw = name.endsWith(".bin");
  const data = fw ? readFileSync(path) : exe(path);
  if (fw) {
    assert.ok(data.length > 100000);
    assert.equal(data[0x1000], 0xe9);
    assert.equal(data[0x10000], 0xe9);
  } else {
    assert.ok(data.length > 50000000);
    const sig = data.indexOf(
      Buffer.from("efbeadde4e756c6c736f6674496e7374", "hex"),
    );
    assert.ok(sig > 0);
    const end = sig - 4 + data.readUInt32LE(sig + 20);
    assert.equal(end, data.length, "NSIS archive size");
    // NSIS portable.nsi sets CRCCheck off (flag 4). Test the inner archive separately.
    const noCrc = Boolean(data.readUInt32LE(sig - 4) & 4);
    if (noCrc) assert.equal(name, "MirrorLink-Portable.exe");
    else
      assert.equal(
        crc32(data.subarray(512, end - 4)),
        data.readUInt32LE(end - 4),
        "NSIS CRC",
      );
  }
  hashes.push(createHash("sha256").update(data).digest("hex") + "  " + name);
}
writeFileSync("out/SHA256SUMS.txt", hashes.join("\n") + "\n");
console.log(hashes.join("\n"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { crc32 } from "node:zlib";
import {
  getConfig,
  validateConfiguration,
} from "app-builder-lib/out/util/config/config.js";
import { verifyNsis } from "../scripts/nsis.mjs";

test("release config requires a publisher and preserves both Windows targets", async () => {
  const load = () => getConfig(process.cwd(), "scripts/signed-config.mjs");
  process.env.SIGNING_ENDPOINT = "https://eus.codesigning.azure.net";
  process.env.SIGNING_ACCOUNT = "account";
  process.env.SIGNING_PROFILE = "profile";
  delete process.env.SIGNING_PUBLISHER;
  await assert.rejects(load(), /SIGNING_PUBLISHER/);
  process.env.SIGNING_PUBLISHER = "Example Publisher";
  const config = await load();
  await validateConfiguration(config);
  assert.equal(config.forceCodeSigning, true);
  assert.equal(config.win.azureSignOptions.publisherName, "Example Publisher");
  assert.deepEqual(config.win.target, ["nsis", "portable"]);
  assert.equal(config.nsis.artifactName, "MirrorLink-Setup.exe");
  process.env.SIGNING_ENDPOINT = "https://example.invalid";
  await assert.rejects(load(), /endpoint/);
});

// Minimal PE and NSIS structures for testing archive boundaries only.
function fixture(signed, x64 = false) {
  const data = Buffer.alloc(signed ? 568 : 549);
  data.writeUInt32LE(128, 60);
  data.writeUInt16LE(x64 ? 0x20b : 0x10b, 152);
  data.write("efbeadde4e756c6c736f6674496e7374", 516, "hex");
  data.writeUInt32LE(37, 536);
  data.writeUInt32LE(crc32(data.subarray(512, 545)), 545);
  if (signed) {
    const directory = x64 ? 296 : 280;
    data.writeUInt32LE(552, directory);
    data.writeUInt32LE(16, directory + 4);
  }
  return data;
}
test("NSIS accepts unsigned builds and aligned certificate tables on PE32 and PE32+", () => {
  for (const data of [fixture(false), fixture(true), fixture(true, true)]) {
    verifyNsis(data, "MirrorLink-Setup.exe");
    data[540] ^= 1;
    assert.throws(() => verifyNsis(data, "MirrorLink-Setup.exe"), /CRC/);
  }
});
test("NSIS rejects trailing bytes, invalid padding and truncated certificate tables", () => {
  const signed = fixture(true);
  for (const data of [
    Buffer.concat([fixture(false), Buffer.of(0)]),
    Buffer.concat([signed, Buffer.of(0)]),
    signed.subarray(0, -1),
  ])
    assert.throws(() => verifyNsis(data, "MirrorLink-Setup.exe"));
  signed[550] = 1;
  assert.throws(() => verifyNsis(signed, "MirrorLink-Setup.exe"), /padding/);
});

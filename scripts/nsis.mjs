import assert from "node:assert/strict";
import { crc32 } from "node:zlib";

// The NSIS payload ends before the aligned PE certificate table when signed.
// Windows checks the actual signature and trust chain in verify-signatures.ps1.
export function verifyNsis(data, name) {
  const optional = data.readUInt32LE(60) + 24;
  const format = data.readUInt16LE(optional);
  assert.ok(format === 0x10b || format === 0x20b, "Invalid PE format");
  const security = optional + (format === 0x20b ? 112 : 96) + 4 * 8;
  const offset = data.readUInt32LE(security);
  const size = data.readUInt32LE(security + 4);
  const sig = data.indexOf(
    Buffer.from("efbeadde4e756c6c736f6674496e7374", "hex"),
  );
  assert.ok(sig >= 4, "Missing NSIS header");
  const end = sig - 4 + data.readUInt32LE(sig + 20);
  if (offset || size) {
    assert.equal(offset, Math.ceil(end / 8) * 8, "Certificate offset");
    assert.ok(
      data.subarray(end, offset).every((b) => b === 0),
      "Invalid padding",
    );
    assert.ok(size >= 8 && size % 8 === 0, "Certificate size");
    assert.equal(offset + size, data.length, "Certificate table boundary");
  } else {
    assert.equal(end, data.length, "NSIS archive size");
  }
  // The NSIS portable template explicitly disables its CRC check.
  if (data.readUInt32LE(sig - 4) & 4)
    assert.equal(name, "MirrorLink-Portable.exe");
  else
    assert.equal(
      crc32(data.subarray(512, end - 4)),
      data.readUInt32LE(end - 4),
      "NSIS CRC",
    );
}

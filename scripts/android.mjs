import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
const name = "scrcpy-win64-v5.2",
  target = "vendor/android";
await mkdir(target, { recursive: true });
const zip = "vendor/" + name + ".zip";
try {
  await readFile(zip);
} catch {
  execFileSync("curl", [
    "--fail",
    "--location",
    "--silent",
    "--show-error",
    "--retry",
    "3",
    "https://github.com/Genymobile/scrcpy/releases/download/v5.2/" +
      name +
      ".zip",
    "-o",
    zip,
  ]);
}
if (
  createHash("sha256")
    .update(await readFile(zip))
    .digest("hex") !==
  "f5f70ed1f7fa09577f1b6d79743623bfd52f325c5e4d3c37eec6771d8234e0fa"
)
  throw Error("Unexpected scrcpy archive");
for (const file of [
  "adb.exe",
  "AdbWinApi.dll",
  "AdbWinUsbApi.dll",
  "scrcpy-server",
  "LICENSE.txt",
]) {
  const path = name + "/" + file;
  await writeFile(
    target + "/" + file,
    execFileSync(
      process.platform === "win32" ? "tar" : "unzip",
      process.platform === "win32" ? ["-xOf", zip, path] : ["-p", zip, path],
      { maxBuffer: 16000000 },
    ),
  );
}

await writeFile("vendor/empty.rc", "");

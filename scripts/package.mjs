import { copyFile, cp } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { getMakeNsisPath } from "app-builder-lib/out/toolsets/windows.js";

// makensis.cmd reinterprets quoted -X directives on Windows. Use the native
// compiler in Electron Builder's checksum-verified bundle, preserving its plugins.
if (process.platform === "win32" && !process.env.ELECTRON_BUILDER_NSIS_DIR) {
  const bundle = dirname((await getMakeNsisPath("1.2.1")).path);
  const staging = resolve("vendor/nsis");
  await cp(join(bundle, "windows"), staging, { recursive: true });
  await copyFile(join(bundle, "elevate.exe"), join(staging, "elevate.exe"));
  process.env.ELECTRON_BUILDER_NSIS_DIR = staging;
  process.env.ELECTRON_BUILDER_NSIS_RESOURCES_DIR = bundle;
}
await import("electron-builder/cli.js");

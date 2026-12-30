import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";

// These are the only Windows actions the Screen Cast dialog can request.
// No URI, executable, window title or capture ID comes from the renderer.
export function castAction(action: unknown) {
  switch (action) {
    case "projection":
      return "ms-settings:project";
    case "features":
      return "ms-settings:optionalfeatures";
    case "launch":
      return "cast-open";
    case "preview":
      return "cast-window";
    default:
      throw Error("Unknown cast action");
  }
}

export async function receiver(
  dir: string,
  command: "cast-open" | "cast-window",
) {
  const { stdout } = await promisify(execFile)(
    join(dir, "hid", "MirrorLinkHid.exe"),
    [command],
    { timeout: 10000, maxBuffer: 1024, windowsHide: true },
  );
  return stdout.trim();
}

// The receiver lookup supplies the HWND of exactly one visible Windows
// Wireless Display window. Electron uses window:<HWND>:0 for foreign windows.
export class CastPermission {
  private pending?: { id: string; expires: number; approved: boolean };
  clear() {
    this.pending = undefined;
  }
  prepare(hwnd: string) {
    this.clear();
    if (!/^[1-9]\d{0,9}$/.test(hwnd) || Number(hwnd) > 0xffffffff)
      throw Error("Invalid Wireless Display window");
    this.pending = {
      id: "window:" + hwnd + ":0",
      expires: Date.now() + 2000,
      approved: false,
    };
  }
  approve(types?: string[]) {
    const item = this.pending;
    if (
      !item ||
      item.approved ||
      Date.now() >= item.expires ||
      types?.length !== 1 ||
      types[0] !== "video"
    )
      return false;
    item.approved = true;
    return true;
  }
  take(gesture: boolean, video: boolean, audio: boolean) {
    const item = this.pending;
    this.clear();
    if (
      !item?.approved ||
      Date.now() >= item.expires ||
      !gesture ||
      !video ||
      audio
    )
      return null;
    return { video: { id: item.id, name: "Wireless Display" } };
  }
}
